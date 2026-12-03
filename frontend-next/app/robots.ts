import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://padel-russia.online";
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // /api/* — JSON бэкенда, /admin — служебная панель:
        // в индексе им не место, краулинговый бюджет тоже не бесконечный
        disallow: ["/api/", "/admin"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
