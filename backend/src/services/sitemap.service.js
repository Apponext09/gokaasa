import { seoRepository } from '../repositories/seo.repository.js';
import { buildSitemapXml } from '../domain/sitemap.js';

export { buildSitemapXml };

export async function generateSitemapXml({ baseUrl }) {
  const hotels = await seoRepository.listPublishedHotelsForSitemap();
  return buildSitemapXml({ baseUrl, hotels });
}
