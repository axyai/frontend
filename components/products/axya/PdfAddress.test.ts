import { describe, expect, it } from "vitest";
import { paperAddress } from "./PdfAddress";

describe("a paper's address, as pasted into the reader", () => {
  it("reads arXiv ids in every common spelling", () => {
    expect(paperAddress("2401.01234")).toEqual({ kind: "arxiv", id: "2401.01234" });
    expect(paperAddress(" arXiv:2401.01234v2 ")).toEqual({ kind: "arxiv", id: "2401.01234v2" });
    expect(paperAddress("hep-th/9711200")).toEqual({ kind: "arxiv", id: "hep-th/9711200" });
    expect(paperAddress("https://arxiv.org/abs/hep-th/9711200v3")).toEqual({ kind: "arxiv", id: "hep-th/9711200v3" });
    expect(paperAddress("arxiv.org/pdf/1207.7214.pdf")).toEqual({ kind: "arxiv", id: "1207.7214" });
  });

  it("reads DOIs bare, labelled, and inside links", () => {
    expect(paperAddress("10.1007/BF01464225")).toEqual({ kind: "doi", doi: "10.1007/BF01464225" });
    expect(paperAddress("doi: 10.1103/PhysRevLett.116.061102.")).toEqual({ kind: "doi", doi: "10.1103/PhysRevLett.116.061102" });
    expect(paperAddress("https://doi.org/10.1007/BF01464225")).toEqual({ kind: "doi", doi: "10.1007/BF01464225" });
    expect(paperAddress("https://link.springer.com/article/10.1007/BF01464225")).toEqual({ kind: "doi", doi: "10.1007/BF01464225" });
    expect(paperAddress("https://journals.aps.org/prl/abstract/10.1103/PhysRevLett.116.061102")).toEqual({ kind: "doi", doi: "10.1103/PhysRevLett.116.061102" });
    expect(paperAddress("https://doi.org/10.1002%2F%28SICI%291097-0258")).toEqual({ kind: "doi", doi: "10.1002/(SICI)1097-0258" });
  });

  it("refuses what names no paper", () => {
    expect(paperAddress("")).toBeNull();
    expect(paperAddress("Noether 1918")).toBeNull();
    expect(paperAddress("https://example.org/paper.pdf")).toBeNull();
    expect(paperAddress("https://arxiv.org/list/math.AG/recent")).toBeNull();
    expect(paperAddress("javascript:alert(1)")).toBeNull();
    expect(paperAddress("doi:10.1/x")).toBeNull();
  });
});
