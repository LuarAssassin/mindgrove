import type { SearchHit } from "@every-mind/contracts";
import type { MindVault } from "./vault";

const zhSegmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });

const STOP_WORDS = new Set([
  "的",
  "了",
  "和",
  "与",
  "及",
  "或",
  "在",
  "对",
  "为",
  "是",
  "不",
  "并",
  "按",
  "以",
  "由",
  "其",
  "中",
  "等",
  "什么",
  "如何",
  "怎么",
  "为什么",
  "以及",
  "一个",
  "一种",
]);

export function tokenizeZhEn(text: string): string[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  const tokens: string[] = [];

  for (const match of lower.matchAll(/\b\d+(?:,\d{3})+(?:\.\d+)?\b/g)) {
    tokens.push(match[0].replace(/,/g, ""));
  }

  for (const seg of zhSegmenter.segment(lower)) {
    if (!seg.isWordLike) continue;
    const word = seg.segment.trim();
    if (!word || STOP_WORDS.has(word)) continue;
    tokens.push(word);
  }

  for (const match of lower.matchAll(/[\u4E00-\u9FFF]{2,}/g)) {
    const run = match[0];
    for (let i = 0; i < run.length - 1; i += 1) {
      const bigram = run.slice(i, i + 2);
      if (!STOP_WORDS.has(bigram)) tokens.push(bigram);
    }
  }

  return tokens;
}

interface IndexedDoc {
  slug: string;
  length: number;
  termFreqs: Map<string, number>;
  links: string[];
  mapNodeIds: string[];
}

export interface SearchVaultOptions {
  limit?: number;
  expandNeighbors?: boolean;
}

export function searchVault(
  vault: MindVault,
  query: string,
  options: SearchVaultOptions = {},
): SearchHit[] {
  const queryTerms = Array.from(new Set(tokenizeZhEn(query)));
  if (queryTerms.length === 0) return [];

  const cards = vault.listConceptCards();
  if (cards.length === 0) return [];

  const cardBySlug = new Map(cards.map((c) => [c.frontmatter.slug, c]));
  const nodeMapBySlug = new Map<string, string[]>();
  const badgeTextBySlug = new Map<string, string[]>();

  for (const map of vault.listMaps()) {
    for (const node of Object.values(map.nodes)) {
      const slug = node.meta?.conceptSlug;
      if (!slug) continue;
      const list = nodeMapBySlug.get(slug) ?? [];
      list.push(`${map.id}:${node.id}`);
      nodeMapBySlug.set(slug, list);
      if (node.badges.length > 0) {
        const bList = badgeTextBySlug.get(slug) ?? [];
        bList.push(...node.badges.map((b) => b.label));
        badgeTextBySlug.set(slug, bList);
      }
    }
  }

  const docs: IndexedDoc[] = [];
  const docFreq = new Map<string, number>();

  for (const card of cards) {
    const { slug, title, summary, tags, links } = card.frontmatter;
    const tf = new Map<string, number>();
    let weightedLength = 0;

    const addField = (content: string, weight: number): void => {
      for (const token of tokenizeZhEn(content)) {
        tf.set(token, (tf.get(token) ?? 0) + weight);
        weightedLength += weight;
      }
    };

    addField(title, 4);
    addField(summary, 2.5);
    addField(tags.join(" "), 2.5);
    addField((badgeTextBySlug.get(slug) ?? []).join(" "), 2.5);
    addField(card.body, 1);

    for (const term of tf.keys()) {
      docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
    }

    docs.push({
      slug,
      length: Math.max(1, weightedLength),
      termFreqs: tf,
      links,
      mapNodeIds: nodeMapBySlug.get(slug) ?? [],
    });
  }

  const totalDocs = docs.length;
  const avgLength =
    docs.reduce((sum, item) => sum + item.length, 0) / totalDocs;
  const k1 = 1.5;
  const b = 0.75;

  const directScores = new Map<string, number>();
  const matchedBySlug = new Map<string, string[]>();

  for (const doc of docs) {
    let score = 0;
    const matched: string[] = [];
    for (const term of queryTerms) {
      const freq = doc.termFreqs.get(term) ?? 0;
      if (freq <= 0) continue;
      matched.push(term);
      const df = docFreq.get(term) ?? 0;
      const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
      const norm =
        (freq * (k1 + 1)) /
        (freq + k1 * (1 - b + b * (doc.length / avgLength)));
      score += idf * norm;
    }
    if (score > 0) {
      const card = cardBySlug.get(doc.slug);
      const statusWeight =
        card?.frontmatter.status === "reviewed"
          ? 1.08
          : card?.frontmatter.status === "stale"
            ? 0.9
            : 1;
      directScores.set(doc.slug, score * statusWeight);
      matchedBySlug.set(doc.slug, matched);
    }
  }

  const finalScores = new Map(directScores);
  if (options.expandNeighbors !== false) {
    for (const doc of docs) {
      const baseScore = directScores.get(doc.slug) ?? 0;
      if (baseScore <= 0) continue;
      for (const neighborSlug of doc.links) {
        if (!cardBySlug.has(neighborSlug)) continue;
        const boost = baseScore * 0.12;
        if (directScores.has(neighborSlug)) {
          finalScores.set(
            neighborSlug,
            (finalScores.get(neighborSlug) ?? 0) + boost,
          );
        }
      }
    }
  }

  const limit = Math.max(1, options.limit ?? 10);
  return [...finalScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([slug, score]) => {
      const card = cardBySlug.get(slug)!;
      const relatedSlugs = card.frontmatter.links.filter((target) =>
        cardBySlug.has(target),
      );
      return {
        slug,
        title: card.frontmatter.title,
        summary: card.frontmatter.summary,
        status: card.frontmatter.status,
        score: Number(score.toFixed(4)),
        matchedTerms: matchedBySlug.get(slug) ?? [],
        mapNodeIds: nodeMapBySlug.get(slug) ?? [],
        relatedSlugs,
      };
    });
}
