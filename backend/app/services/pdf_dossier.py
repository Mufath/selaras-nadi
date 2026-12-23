from __future__ import annotations

import io
import json
from datetime import datetime, timezone
from typing import List, Optional
from xml.sax.saxutils import escape as xml_escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models import AuditLog, ExportBatch, ExportOrder, SettlementRecord


def _fmt_idr(val: int) -> str:
    sign = "-" if val < 0 else ""
    return f"{sign}Rp {abs(int(val)):,}".replace(",", ".")


def _safe(text: object) -> str:
    """Escape XML special chars (<, >, &) to prevent ReportLab markup injection/crashes."""
    return xml_escape(str(text or ""))


def generate_batch_dossier_pdf(
    batch: ExportBatch,
    orders: List[ExportOrder],
    settlement: Optional[SettlementRecord],
    audits: List[AuditLog],
) -> bytes:
    """Generate clean monochrome Pre-PEB & Audit Dossier PDF (zero gradients/neon)."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=2.2 * cm,
        rightMargin=2.2 * cm,
        topMargin=2.0 * cm,
        bottomMargin=2.0 * cm,
    )

    h1 = ParagraphStyle("H1", fontName="Times-Bold", fontSize=14, leading=18, textColor=colors.black)
    h2 = ParagraphStyle(
        "H2", fontName="Times-Bold", fontSize=11, leading=14, spaceBefore=10, spaceAfter=4, textColor=colors.black
    )
    body = ParagraphStyle("Body", fontName="Times-Roman", fontSize=10, leading=13.5, textColor=colors.black)
    small = ParagraphStyle("Small", fontName="Courier", fontSize=8, leading=10, textColor=colors.HexColor("#333333"))

    story = [
        Paragraph("SELARASNADI - DOSSIER PRA-PEB &amp; JEJAK AUDIT KEPATUHAN", h1),
        Paragraph(
            f"Batch ID: <b>{_safe(batch.batch_id)}</b> | Status: <b>{_safe(batch.status)}</b> | "
            f"Dihasilkan: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
            body,
        ),
        Spacer(1, 0.3 * cm),
        Paragraph("1. Ringkasan Konsolidasi Kontrak &amp; Tarif Layanan PT DSI (PP 45/2026)", h2),
    ]

    summary_rows = [
        ["Parameter", "Nilai"],
        ["Komoditas / HS Code", f"{batch.commodity_group} / {batch.hs_code}"],
        ["Pembeli / Pelabuhan Tujuan", f"{batch.buyer_name} ({batch.buyer_code}) - {batch.port_dest}"],
        ["Jumlah PO / Volume Total", f"{batch.order_count} PO / {batch.total_qty_mt:,.2f} MT"],
        ["Total Nilai FOB", _fmt_idr(batch.total_fob_idr)],
        ["Biaya DSI Jika Terpisah", _fmt_idr(batch.separate_dsi_fee_idr)],
        ["Biaya DSI Setelah Konsolidasi", _fmt_idr(batch.batched_dsi_fee_idr)],
        ["Hemat Kotor Biaya Tetap", _fmt_idr(batch.gross_saving_idr)],
        ["Penalti & Biaya Simpan", f"{_fmt_idr(batch.delay_penalty_idr)} / {_fmt_idr(batch.storage_cost_idr)}"],
        ["Status Ambang DHE SDA (USD 250rb)", "TERPICU (100% 12 bln)" if batch.dhe_lock_flag else "DI BAWAH AMBANG"],
        ["Estimasi Penghematan Bersih", _fmt_idr(batch.net_saving_idr)],
        ["Skor Risiko Telat (ML)", f"{batch.ml_delay_risk_score:.2f}"],
    ]
    tbl = Table(summary_rows, colWidths=[6.6 * cm, 9.8 * cm])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFEFEF")),
                ("FONTNAME", (0, 0), (-1, 0), "Times-Bold"),
                ("FONTNAME", (0, 1), (-1, -1), "Times-Roman"),
                ("FONTSIZE", (0, 0), (-1, -1), 9.5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.black),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(tbl)
    story.append(Spacer(1, 0.25 * cm))
    story.append(Paragraph(f"<b>Rasional:</b> {_safe(batch.rationale)}", body))

    flags = json.loads(batch.compliance_flags_json or "[]")
    if flags:
        story.append(Paragraph("<b>Compliance &amp; Risk Flags:</b> " + " | ".join(_safe(f) for f in flags), body))

    story.append(Paragraph("2. Daftar Pesanan (PO) Terkonsolidasi", h2))
    po_rows = [["Order ID", "Volume (MT)", "Harga/MT", "FOB (IDR)", "Jendela Kirim"]]
    for o in orders:
        po_rows.append(
            [
                o.order_id,
                f"{o.qty_mt:,.1f}",
                _fmt_idr(o.unit_price_idr),
                _fmt_idr(o.fob_value_idr),
                f"{o.ship_window_start} s.d. {o.ship_window_end}",
            ]
        )
    ptbl = Table(po_rows, colWidths=[3.0 * cm, 2.3 * cm, 3.2 * cm, 3.7 * cm, 4.2 * cm])
    ptbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFEFEF")),
                ("FONTNAME", (0, 0), (-1, 0), "Times-Bold"),
                ("FONTNAME", (0, 1), (-1, -1), "Times-Roman"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.black),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    story.append(ptbl)

    if settlement:
        story.append(Paragraph("3. Ringkasan Rekonsiliasi Kas Bersih (Tahap 2)", h2))
        s_rows = [
            ["Settlement ID", settlement.settlement_id, "Status", settlement.status],
            ["Expected Net", _fmt_idr(settlement.expected_net_idr), "Received Net", _fmt_idr(settlement.received_net_idr)],
            [
                "Selisih Total",
                _fmt_idr(settlement.variance_idr),
                "Anomali ML / Conf.",
                f"{settlement.ml_anomaly_score:.2f} / {settlement.match_confidence:.2f}",
            ],
        ]
        stbl = Table(s_rows, colWidths=[3.2 * cm, 5.0 * cm, 3.2 * cm, 5.0 * cm])
        stbl.setStyle(
            TableStyle(
                [
                    ("FONTNAME", (0, 0), (-1, -1), "Times-Roman"),
                    ("FONTNAME", (0, 0), (0, -1), "Times-Bold"),
                    ("FONTNAME", (2, 0), (2, -1), "Times-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.8),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.black),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(stbl)

    story.append(Paragraph("4. Jejak Audit Kriptografis (SHA-256 Chain - Zero Plaintext Secrets)", h2))
    for a in audits[-8:]:
        story.append(
            Paragraph(
                f"{_safe(a.created_at_iso[:19])}Z | {_safe(a.log_id)} | {_safe(a.event_type)} "
                f"({_safe(a.actor_role)}) | hash={_safe(a.entry_hash[:16])}...",
                small,
            )
        )

    story.append(Spacer(1, 0.3 * cm))
    story.append(
        Paragraph(
            "<i>Disclaimer: Berkas ini adalah alat bantu keputusan internal berbasis data sintetis (Tech League GDGoC IPB 2026). "
            "Verifikasi kepabeanan dan hukum tetap mengacu pada Portal NADI (PT DSI) dan PPJK resmi.</i>",
            body,
        )
    )

    doc.build(story)
    return buf.getvalue()
