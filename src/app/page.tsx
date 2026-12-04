import AppHeader from "@/components/AppHeader";
import Desk from "@/components/Desk";

export default function Home() {
  return (
    <>
      <AppHeader current="desk" />
      <Desk />
    </>
  );
}
