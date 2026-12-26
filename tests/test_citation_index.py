from agrilaw.citation_index import add_links, source_kind


def test_link_document_numbers_normalizes_and_preserves_same_number_alternatives():
    def row(key, no, content=""):
        return dict(id=key, no=no, s="", c=content)

    no = "農糧企字第0931072045號"
    rows = [row("a", no), row("b", no), row("c", "水保字第0931072045號"),
            row("d", "農字第1111111111號", "參照農糧企字第○九三一○七二○四五號，及農字第1111111111號")]
    add_links(rows)
    assert rows[-1]["refs"] == ["a", "b"]
    assert rows[-1]["afa_refs"] == [no]
    assert not any(r.get("refs") for r in rows[:-1])


def test_source_evidence_labels():
    assert source_kind({"content": "摘錄", "flags": ["course_summary"]}) == "excerpt"
    assert source_kind({"content": ""}) == "number"
    assert source_kind({"content": "公文", "sources": [{"url": "https://example.org", "source_id": "rmis-lawexp"}]}) == "published"
