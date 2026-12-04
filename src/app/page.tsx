import AppHeader from "@/components/AppHeader";
import Desk from "@/components/Desk";
import LiveDesk from "@/components/LiveDesk";
import { backendMode } from "@/lib/config";

export default function Home() {
  return (
    <>
      <AppHeader current="desk" />
      {backendMode ? <LiveDesk /> : <Desk />}
    </>
  );
}
