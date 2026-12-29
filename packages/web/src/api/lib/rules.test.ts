import { describe, expect, test } from "bun:test";
import { parseHtmlListing, parseRss } from "./parsers";
import { parseIso } from "./pipeline";
import { draftFromText, eventFromCandidate, findDay, findFood } from "./rules";

const read = (title: string, rest = "") =>
  eventFromCandidate({ title, detailUrl: null, rawText: `TITLE: ${title}\n${rest}` })!;

describe("food", () => {
  test.each([
    ["FDOC Pizza Party", ""],
    ["Club fair", "Lunch will be provided."],
    ["Movie night", "Free popcorn while supplies last"],
    ["Research talk", "Light refreshments will be served."],
    ["Welcome Back BBQ", ""],
    ["Study Break", "Come get donuts and coffee"],
  ])("%s %s has food", (title, body) => {
    const food = findFood(title, body);
    expect(food).not.toBeNull();
    expect(`${title}\n${body}`).toContain(food!.evidence);
  });
  test.each([
    ["Canned Food Drive", ""],
    ["Brown bag seminar", "Bring your own lunch."],
    ["Food Insecurity Panel", ""],
    ["Basketball vs. Union", "Food will be available for purchase."],
    ["Chapel", "Join us for worship"],
    ["Seminar", "Lunch is not provided."],
    ["Career day", "Meet after lunch in the atrium"],
  ])("%s %s has no food", (title, body) => expect(findFood(title, body)).toBeNull());
  test("a disclaimer does not hide real food elsewhere", () =>
    expect(findFood("Food drive kickoff", "Free pizza for volunteers!")?.type).toBe("pizza"));
});

describe("dates", () => {
  test("next occurrence when the year is missing", () => {
    expect(findDay("Monday, January 11 - All Day", "2026-12-29")).toBe("2027-01-11");
    expect(findDay("Dec. 30, 7pm", "2026-12-29")).toBe("2026-12-30");
  });
  test("no date, impossible date", () => {
    expect(findDay("You may bring 2 friends")).toBeNull();
    expect(findDay("February 31, 2027")).toBeNull();
  });
  test("feed formats", () => {
    expect(read("Abc", "START: 2027-01-12T16:00:00\nEND: 2027-01-12T17:15:00").startsAtIso).toBe("2027-01-12T16:00");
    expect(read("Abc", "START: 2027-01-12 16:00:00").startsAtIso).toBe("2027-01-12T16:00");
    expect(read("Abc", "DATE: 2027-01-12\nTIME: 09:30 - 11:00").endsAtIso).toBe("2027-01-12T11:00");
    expect(read("Abc", "DATE: Tue, 29 Dec 2026 06:00:00 +0000\nALL_DAY: yes").startsAtIso).toBe("2026-12-29T06:00:00.000Z");
  });
  test("printed times in Nashville", () => {
    const e = read("Abc", "DATE: Tuesday, January 12, 2027 4:00 PM-5:15 PM");
    expect(e.startsAtIso).toBe("2027-01-12T16:00");
    expect(e.endsAtIso).toBe("2027-01-12T17:15");
    expect(parseIso(e.startsAtIso)!.toISOString()).toBe("2027-01-12T22:00:00.000Z");
    expect(read("Abc", "DATE: Jan 5, 2027, 11-1pm").startsAtIso).toBe("2027-01-05T11:00");
    expect(read("Abc", "DATE: Jan 5, 2027, 7-9pm").startsAtIso).toBe("2027-01-05T19:00");
  });
});

test("cost and who can come", () => {
  expect(read("Gala", "DESCRIPTION: Tickets are $25").isFree).toBe(false);
  expect(read("Trivia", "DESCRIPTION: Win a $50 gift card").isFree).toBe(true);
  expect(read("Abc", "CATEGORIES: Open to the public").eligibility).toBe("public");
  expect(read("Abc", "CATEGORIES: Academics, Vanderbilt Community Only").eligibility).toBe("school_only");
  expect(read("Abc", "DESCRIPTION: Open to all students").eligibility).toBe("students_welcome");
});

test("rss categories and place", () => {
  const [c] = parseRss(
    `<item><title>Study Break</title><link>https://x.edu/event/1</link><pubDate>Wed, 13 Jan 2027 01:00:00 +0000</pubDate><category>Open to the public</category><georss:featurename>Rand Hall</georss:featurename><description><![CDATA[<p>Free pizza!</p>]]></description></item>`, 5);
  const e = eventFromCandidate(c!)!;
  expect(e).toMatchObject({ location: "Rand Hall", eligibility: "public", hasFood: true, startsAtIso: "2027-01-13T01:00:00.000Z" });
});

const row = (date: string, slug: string, title: string, place: string) =>
  `<div class="card"><div><span>${date}</span></div><h3><a href="/events/${slug}"><span>${title}</span></a></h3><div>${place}</div></div>`;
test("listing page, date first", () => {
  const html = `<nav><a href="/events">Events</a><a href="/about">About us</a></nav><p>Updated May 2</p>
  ${row("Friday, January 8, 2027 9:00 AM-3:00 PM", "art", "Contemplative Art Retreat", "Longview Mansion")}
  ${row("Monday, January 11 - All Day", "seminar", "Seminar in Hermeneutics", "Ezell Center and online")}
  <footer><a href="/events/archive-page">Archive of events</a></footer>`;
  const list = parseHtmlListing(html, "https://lipscomb.edu/news/upcoming-events", 50);
  expect(list.map((c) => c.title)).toEqual(["Contemplative Art Retreat", "Seminar in Hermeneutics"]);
  const e = eventFromCandidate(list[0]!)!;
  expect(e).toMatchObject({ startsAtIso: "2027-01-08T09:00", location: "Longview Mansion", detailUrl: "https://lipscomb.edu/events/art" });
});
test("listing page, title first", () => {
  const html = `<li><a href="/event/1-a">First thing</a><p>Jan 8, 2027</p><p>7:00 PM</p></li><li><a href="/event/2-b">Second thing</a><p>Jan 9, 2027</p></li>`;
  const list = parseHtmlListing(html, "https://x.edu/", 50).map((c) => eventFromCandidate(c)!);
  expect(list.map((e) => [e.title, e.startsAtIso])).toEqual([["First thing", "2027-01-08T19:00"], ["Second thing", "2027-01-09T00:00"]]);
});

test("pasted flyer", () => {
  const d = draftFromText("FREE PIZZA + game night\nTrevecca SGA\nThursday Jan 14, 2027, 7pm, Boone Business Building lobby", null);
  expect(d).toMatchObject({ isEvent: true, org: "Trevecca", hasFood: true, startsAtIso: "2027-01-14T19:00" });
  expect(draftFromText("hello there friend", null).isEvent).toBe(false);
});
