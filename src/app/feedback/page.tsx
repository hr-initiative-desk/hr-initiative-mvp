import { redirect } from "next/navigation";

// Feedback is a dialog now, not a page. Old links still work: they land on Today with the dialog open.
export default function Page() { redirect("/?feedback=1"); }
