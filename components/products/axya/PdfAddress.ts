/* What a person pastes to bring a paper into the reader, read as the route that fetches it: an arXiv id (2401.01234, arXiv:2401.01234v2, hep-th/9901001, or an arxiv.org link to its abstract or PDF) for POST /arxiv/fetch, or a DOI (10.1007/BF01464225, doi:…, a doi.org link, or a publisher's link with the DOI in it) for POST /doi/fetch. Pure, so it is tested without a browser; the shapes are the server's own (backend/src/modules/arxiv/dto, backend/src/modules/doi/dto). */

export type PaperAddress = { kind: "arxiv"; id: string } | { kind: "doi"; doi: string };

const ARXIV_ID = /^([a-z-]+(\.[a-z]{2})?\/\d{7}|\d{4}\.\d{4,5})(v\d+)?$/i;
const DOI = /^10\.\d{4,9}(\.\d+)*\/(?!\.{1,2}(\/|$))(?!.*\/\.{1,2}(\/|$))[^\s?#]+$/;

function decoded(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/* A DOI found at the start of `text`, without the punctuation a sentence or a link leaves after it. */
function doiIn(text: string): string | null {
  const match = /10\.\d{4,9}(?:\.\d+)*\/\S+/.exec(text);
  if (!match) return null;
  const doi = match[0].replace(/[.,;:)\]}>"']+$/, "");
  return DOI.test(doi) && doi.length <= 300 ? doi : null;
}

export function paperAddress(input: string): PaperAddress | null {
  const text = input.trim().replace(/^<|>$/g, "").trim();
  if (!text || text.length > 600) return null;
  const bare = text.replace(/^arxiv:\s*/i, "");
  if (ARXIV_ID.test(bare)) return { kind: "arxiv", id: bare };
  const doiLabel = /^doi:\s*/i.exec(text);
  if (doiLabel || /^10\./.test(text)) {
    const doi = doiIn(text.slice(doiLabel?.[0].length ?? 0));
    return doi ? { kind: "doi", doi } : null;
  }
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = decoded(url.pathname);
  if (host === "arxiv.org" || host.endsWith(".arxiv.org")) {
    const match = /^\/(?:abs|pdf|html)\/(.+?)(?:\.pdf)?\/?$/i.exec(path);
    return match && ARXIV_ID.test(match[1]) ? { kind: "arxiv", id: match[1] } : null;
  }
  const doi = doiIn(path.replace(/^\//, "")) ?? doiIn(path);
  return doi ? { kind: "doi", doi: doi.replace(/\/(?:full|abstract|pdf|epdf|html)$/i, "").replace(/\.pdf$/i, "") } : null;
}
