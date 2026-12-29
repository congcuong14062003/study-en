import { Landing } from "@/components/landing";
import { siteDescription, siteName } from "@/lib/site";
import { availableLanguages, learningLanguages } from "@/lib/languages";
export default function HomePage() {
  const data = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteName,
    inLanguage: "vi",
    url: process.env.NEXTAUTH_URL || "http://localhost:3000",
    description: siteDescription,
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(data).replace(/</g, "\\u003c"),
        }}
      />
      <Landing languages={availableLanguages.map((code) => learningLanguages[code].name)} />
    </>
  );
}
