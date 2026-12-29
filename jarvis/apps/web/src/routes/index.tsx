import { createFileRoute } from "@tanstack/react-router";

import { useAppName } from "@/app-name";
import { JarvisChat } from "@/components/jarvis-chat";

const Home = () => {
  const appName = useAppName();
  return <JarvisChat appName={appName} />;
};

export const Route = createFileRoute("/")({
  staticData: { landing: true },
  component: Home,
});
