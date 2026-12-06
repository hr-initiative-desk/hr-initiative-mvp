import type { Metadata } from "next";
import CompanyPage from "@/components/company/CompanyPage";
import { companies } from "@/ui/copy/companies";

export const metadata: Metadata = { title: companies.page.title };

export default function Page() {
  return <CompanyPage />;
}
