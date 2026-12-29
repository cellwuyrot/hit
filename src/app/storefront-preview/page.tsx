import { notFound } from "next/navigation";
import { loadStorefront } from "@/lib/storefront-data";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import StorefrontHome from "@/components/storefront/StorefrontHome";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "ТОПХИТ — локальный макет главной",
  robots: { index: false, follow: false },
};

export default async function PreviewPage() {
  if (process.env.TOPHITT_STOREFRONT_PREVIEW !== "1") notFound();

  return <><Header /><StorefrontHome data={await loadStorefront()} /><Footer /></>;
}
