import { useHashPath } from "./hooks/useHashPath";
import { useAuth } from "./hooks/useAuth";
import { useTheme } from "./hooks/useTheme";
import { Landing } from "./site/Landing";
import { Console } from "./app/Console";
import { SignIn } from "./app/SignIn";

export function App(): JSX.Element {
  const path = useHashPath();
  const auth = useAuth();
  useTheme();

  const consoleRoute = path.startsWith("/console");

  if (!consoleRoute) return <Landing />;

  if (auth.loading) {
    return (
      <div className="state" style={{ paddingTop: "40vh" }}>
        <span className="spinner" /> <span>Checking the session</span>
      </div>
    );
  }

  if (!auth.session) return <SignIn />;

  return <Console token={auth.session.access_token} />;
}
