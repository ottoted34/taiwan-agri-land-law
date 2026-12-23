import io
import re
from zipfile import ZipFile

from agrilaw.collectors.moj_law import MojLawCollector, ENDPOINTS
from fakeclient import FakeClient, moj_zip


def order_xml():
    stream = io.BytesIO()
    with ZipFile(stream, "w") as archive:
        archive.writestr("ChOrder.xml", '<Laws UpdateDate="2026/12/11 上午 12:00:00">' +
                         '<Law><LawName>測試</LawName></Law>' * 100 + """
        <Law>
         <LawLevel>命令</LawLevel><LawName>申請農業用地作農業設施容許使用審查辦法</LawName>
         <LawURL>https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=M0020022</LawURL>
         <LawModifiedDate>20251231</LawModifiedDate>
         <LawAttachements><File><FileName>附表一.pdf</FileName><FileURL>https://law.moj.gov.tw/test</FileURL></File></LawAttachements>
         <LawArticles><Article><ArticleType>A</ArticleType><ArticleNo>第 1 條</ArticleNo>
           <ArticleConctent>測試文字</ArticleConctent></Article></LawArticles>
        </Law></Laws>""")
    return stream.getvalue()


def test_xml_fallback():
    backup = ENDPOINTS["order"].replace("/json", "/xml")
    client = FakeClient({re.escape(ENDPOINTS["law"]): moj_zip("law"), re.escape(backup): order_xml()})
    result = MojLawCollector({}, client).collect("daily")
    assert client.calls == [ENDPOINTS["law"], ENDPOINTS["order"], backup]
    item = next(rec for rec in result.records if rec["id"] == "M0020022")
    assert result.status == "ok" and "XML" in result.notes[0]
    assert item["source"]["url"] == backup and item["source"]["dataset_update"].startswith("2026/12")
    assert item["articles"][0]["text"] == "測試文字"
    assert item["attachments"][0]["name"] == "附表一.pdf"


def test_both_formats_down():
    client = FakeClient({re.escape(ENDPOINTS["law"]): moj_zip("law")})
    result = MojLawCollector({}, client).collect("daily")
    assert result.status == "partial" and not result.complete
    assert "待核對" in result.notes[0] and "廢止" not in result.notes[0]
    assert all(rec["level"] == "法律" for rec in result.records)


def test_older_xml_does_not_replace_newer_record(data_dir):
    from collections import Counter
    from agrilaw.sync import Run
    from agrilaw.collectors.base import CollectResult

    run = Run("daily")
    item = {"id": "M0020022", "name": "測試法規", "modified_date": "2026-01-01"}
    run.laws.put(item)
    older = {**item, "modified_date": "2025-12-31", "source": {"url": "https://law.moj.gov.tw/api/ch/order/xml"}}
    result = CollectResult("moj-law-api", "law", records=[older])
    run.apply_laws_moj(result, Counter())
    assert run.laws.get("M0020022") == item
    assert not result.complete and result.status == "partial" and "保留" in result.errors[0]
