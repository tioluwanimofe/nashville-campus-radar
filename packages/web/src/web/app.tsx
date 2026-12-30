import { Route, Switch } from "wouter";
import Index from "./pages/index";
import Feed from "./pages/feed";
import Admin from "./pages/admin";
import Manual from "./pages/manual";
import Submit from "./pages/submit";
import { Provider } from "./components/provider";

function App() {
  return (
    <Provider>
      <Switch>
        <Route path="/" component={Index} />
        <Route path="/feed" component={Feed} />
        <Route path="/admin" component={Admin} />
        <Route path="/submit" component={Submit} />
        <Route path="/manual" component={Manual} />
      </Switch>
    </Provider>
  );
}

export default App;
