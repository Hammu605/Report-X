import type { LabSettings } from '../../../src/shared/types';
import type { SqliteStore } from '../sqliteStore';

/** Manages lab profile, Page Setup, Watermark Studio settings, and catalogue sync. */
export class SettingsRepo {
  constructor(private readonly store: SqliteStore) {}

  getSettings(): LabSettings {
    const row = this.store.queryOne<Record<string, unknown>>('SELECT * FROM settings LIMIT 1');
    if (!row) {
      throw new Error('Lab settings row missing.');
    }
    return {
      id: String(row.id),
      labName: String(row.lab_name ?? ''),
      tagline: String(row.tagline ?? ''),
      address: String(row.address ?? ''),
      phones: String(row.phones ?? ''),
      email: String(row.email ?? ''),
      website: String(row.website ?? ''),
      nablNumber: String(row.nabl_number ?? ''),
      footerText: String(row.footer_text ?? ''),
      logoDataUrl: String(row.logo_data_url ?? ''),
      bannerDataUrl: String(row.banner_data_url ?? ''),
      watermarkDataUrl: String(row.watermark_data_url ?? ''),
      watermarkEnabled: Number(row.watermark_enabled ?? 0) === 1,
      watermarkOpacity: Number(row.watermark_opacity ?? 0.08),
      watermarkMode: (String(row.watermark_mode ?? 'off') as LabSettings['watermarkMode']),
      watermarkText: String(row.watermark_text ?? ''),
      watermarkFontFamily: String(row.watermark_font_family ?? 'Arial, Helvetica, sans-serif'),
      watermarkFontSizePx: Number(row.watermark_font_size_px ?? 48),
      watermarkFontWeight: (String(row.watermark_font_weight ?? 'bold') === 'normal' ? 'normal' : 'bold'),
      watermarkColor: String(row.watermark_color ?? '#64748b'),
      watermarkAngleDeg: Number(row.watermark_angle_deg ?? -32),
      doctorName: String(row.doctor_name ?? ''),
      doctorQualification: String(row.doctor_qualification ?? ''),
      signatureDataUrl: String(row.signature_data_url ?? ''),
      dualSignatureEnabled: Number(row.dual_signature_enabled ?? 0) === 1,
      techName: String(row.tech_name ?? ''),
      techQualification: String(row.tech_qualification ?? ''),
      techSignatureDataUrl: String(row.tech_signature_data_url ?? ''),
      showSignatureDefault: Number(row.show_signature_default ?? 1) === 1,
      letterheadDefault: Number(row.letterhead_default ?? 1) === 1,
      paperSize: String(row.paper_size ?? 'A4') as LabSettings['paperSize'],
      orientation: String(row.orientation ?? 'portrait') as LabSettings['orientation'],
      marginTopMm: Number(row.margin_top_mm ?? 10),
      marginBottomMm: Number(row.margin_bottom_mm ?? 10),
      marginLeftMm: Number(row.margin_left_mm ?? 12),
      marginRightMm: Number(row.margin_right_mm ?? 12),
      letterheadTopMarginMm: Number(row.letterhead_top_margin_mm ?? 36),
      letterheadBottomMarginMm: Number(row.letterhead_bottom_margin_mm ?? 22),
      letterheadLeftMarginMm: Number(row.letterhead_left_margin_mm ?? 12),
      letterheadRightMarginMm: Number(row.letterhead_right_margin_mm ?? 12),
      fontFamily: String(row.font_family ?? 'Arial, Helvetica, sans-serif'),
      fontSizePt: Number(row.font_size_pt ?? 10.5),
      rowDensity: String(row.row_density ?? 'normal') as LabSettings['rowDensity'],
      headerStyle: String(row.header_style ?? 'classic_split') as LabSettings['headerStyle'],
      accentColor: String(row.accent_color ?? '#1e4fc2'),
      showQrCode: Number(row.show_qr_code ?? 1) === 1,
      showBarcode: Number(row.show_barcode ?? 1) === 1,
      showTestMethod: Number(row.show_test_method ?? 0) === 1,
      showPageNumbers: Number(row.show_page_numbers ?? 1) === 1,
      showCollectedReportedTimes: Number(row.show_collected_reported_times ?? 1) === 1,
      showDraftWatermark: Number(row.show_draft_watermark ?? 1) === 1,
      receiptFormatDefault: String(row.receipt_format_default ?? 'a5') as LabSettings['receiptFormatDefault'],
      barcodeWidthMm: Number(row.barcode_width_mm ?? 50),
      barcodeHeightMm: Number(row.barcode_height_mm ?? 25),
      uidPrefix: String(row.uid_prefix ?? ''),
      nextUid: Number(row.next_uid ?? 45001),
      invoicePrefix: String(row.invoice_prefix ?? 'INV-'),
      nextInvoiceNo: Number(row.next_invoice_no ?? 1001),
      fullPageImageDataUrl: String(row.full_page_image_data_url ?? ''),
      headerHeightMm: Number(row.header_height_mm ?? 10),
      footerHeightMm: Number(row.footer_height_mm ?? 10),
      sidePaddingMm: Number(row.side_padding_mm ?? 5),
      signatureOnLetterhead: Number(row.signature_on_letterhead ?? 1) === 1,
      doctorNameOnLetterhead: Number(row.doctor_name_on_letterhead ?? 1) === 1,
      signatureOnPlain: Number(row.signature_on_plain ?? 1) === 1,
      doctorNameOnPlain: Number(row.doctor_name_on_plain ?? 1) === 1,
      fontSizePx: Number(row.font_size_px ?? 10),
      lineSpacing: Number(row.line_spacing ?? 0),
      abnormalValueStyle: String(row.abnormal_value_style ?? 'bold') as LabSettings['abnormalValueStyle'],
      abnormalSymbolStyle: String(row.abnormal_symbol_style ?? 'letters') as LabSettings['abnormalSymbolStyle'],
      abnormalColorScheme: String(row.abnormal_color_scheme ?? 'red-blue') as LabSettings['abnormalColorScheme'],
      signatoriesJson: String(row.signatories_json ?? '[]'),
      invoiceHeaderJson: String(row.invoice_header_json ?? '{}'),
      taxEnabled: Number(row.tax_enabled ?? 0) === 1,
      taxMode: (String(row.tax_mode ?? 'exempt') as LabSettings['taxMode']),
      gstPercent: Number(row.gst_percent ?? 0),
      gstin: String(row.gstin ?? ''),
      stateName: String(row.state_name ?? ''),
      updatedAt: String(row.updated_at ?? ''),
    };
  }

  syncSeedCatalogue(): { addedGroups: number; addedPackages: number; totalGroups: number } {
    return this.store.syncSeedCatalogue();
  }

  updateSettings(patch: Partial<LabSettings>, opts?: { skipPersist?: boolean }): LabSettings {
    const current = this.getSettings();
    const merged: LabSettings = { ...current, ...patch, updatedAt: new Date().toISOString() };
    if (patch.watermarkMode !== undefined && patch.watermarkEnabled === undefined) {
      merged.watermarkEnabled = patch.watermarkMode !== 'off';
    } else if (patch.watermarkEnabled !== undefined && patch.watermarkMode === undefined) {
      merged.watermarkMode = patch.watermarkEnabled
        ? (merged.watermarkText ?? '').trim()
          ? 'text'
          : merged.watermarkDataUrl
            ? 'image'
            : 'text'
        : 'off';
    }
    this.store.run(
      `UPDATE settings SET
        lab_name = ?, tagline = ?, address = ?, phones = ?, email = ?, website = ?,
        nabl_number = ?, footer_text = ?,
        logo_data_url = ?, banner_data_url = ?, watermark_data_url = ?, watermark_enabled = ?, watermark_opacity = ?,
        watermark_mode = ?, watermark_text = ?, watermark_font_family = ?, watermark_font_size_px = ?,
        watermark_font_weight = ?, watermark_color = ?, watermark_angle_deg = ?,
        doctor_name = ?, doctor_qualification = ?, signature_data_url = ?,
        dual_signature_enabled = ?, tech_name = ?, tech_qualification = ?, tech_signature_data_url = ?,
        show_signature_default = ?, letterhead_default = ?,
        paper_size = ?, orientation = ?,
        margin_top_mm = ?, margin_bottom_mm = ?, margin_left_mm = ?, margin_right_mm = ?,
        letterhead_top_margin_mm = ?, letterhead_bottom_margin_mm = ?, letterhead_left_margin_mm = ?, letterhead_right_margin_mm = ?,
        font_family = ?, font_size_pt = ?, row_density = ?, header_style = ?, accent_color = ?,
        show_qr_code = ?, show_barcode = ?, show_test_method = ?, show_page_numbers = ?, show_collected_reported_times = ?, show_draft_watermark = ?,
        receipt_format_default = ?, barcode_width_mm = ?, barcode_height_mm = ?,
        uid_prefix = ?, next_uid = ?, invoice_prefix = ?, next_invoice_no = ?,
        full_page_image_data_url = ?, header_height_mm = ?, footer_height_mm = ?, side_padding_mm = ?,
        signature_on_letterhead = ?, doctor_name_on_letterhead = ?, signature_on_plain = ?, doctor_name_on_plain = ?,
        font_size_px = ?, line_spacing = ?, abnormal_value_style = ?, abnormal_symbol_style = ?, abnormal_color_scheme = ?,
        signatories_json = ?, invoice_header_json = ?,
        tax_enabled = ?, tax_mode = ?, gst_percent = ?, gstin = ?, state_name = ?,
        updated_at = ?, sync_dirty = 1
      WHERE id = ?`,
      [
        merged.labName,
        merged.tagline,
        merged.address,
        merged.phones,
        merged.email,
        merged.website,
        merged.nablNumber,
        merged.footerText,
        merged.logoDataUrl,
        merged.bannerDataUrl,
        merged.watermarkDataUrl,
        merged.watermarkEnabled ? 1 : 0,
        merged.watermarkOpacity,
        merged.watermarkMode ?? 'off',
        merged.watermarkText ?? '',
        merged.watermarkFontFamily ?? 'Arial, Helvetica, sans-serif',
        merged.watermarkFontSizePx ?? 48,
        merged.watermarkFontWeight ?? 'bold',
        merged.watermarkColor ?? '#64748b',
        merged.watermarkAngleDeg ?? -32,
        merged.doctorName,
        merged.doctorQualification,
        merged.signatureDataUrl,
        merged.dualSignatureEnabled ? 1 : 0,
        merged.techName,
        merged.techQualification,
        merged.techSignatureDataUrl,
        merged.showSignatureDefault ? 1 : 0,
        merged.letterheadDefault ? 1 : 0,
        merged.paperSize,
        merged.orientation,
        merged.marginTopMm,
        merged.marginBottomMm,
        merged.marginLeftMm,
        merged.marginRightMm,
        merged.letterheadTopMarginMm,
        merged.letterheadBottomMarginMm,
        merged.letterheadLeftMarginMm,
        merged.letterheadRightMarginMm,
        merged.fontFamily,
        merged.fontSizePt,
        merged.rowDensity,
        merged.headerStyle,
        merged.accentColor,
        merged.showQrCode ? 1 : 0,
        merged.showBarcode ? 1 : 0,
        merged.showTestMethod ? 1 : 0,
        merged.showPageNumbers ? 1 : 0,
        merged.showCollectedReportedTimes ? 1 : 0,
        merged.showDraftWatermark ? 1 : 0,
        merged.receiptFormatDefault,
        merged.barcodeWidthMm,
        merged.barcodeHeightMm,
        merged.uidPrefix,
        merged.nextUid,
        merged.invoicePrefix,
        merged.nextInvoiceNo,
        merged.fullPageImageDataUrl ?? '',
        merged.headerHeightMm ?? 10,
        merged.footerHeightMm ?? 10,
        merged.sidePaddingMm ?? 5,
        merged.signatureOnLetterhead === false ? 0 : 1,
        merged.doctorNameOnLetterhead === false ? 0 : 1,
        merged.signatureOnPlain === false ? 0 : 1,
        merged.doctorNameOnPlain === false ? 0 : 1,
        merged.fontSizePx ?? 10,
        merged.lineSpacing ?? 0,
        merged.abnormalValueStyle ?? 'bold',
        merged.abnormalSymbolStyle ?? 'letters',
        merged.abnormalColorScheme ?? 'red-blue',
        merged.signatoriesJson ?? '[]',
        merged.invoiceHeaderJson ?? '{}',
        merged.taxEnabled ? 1 : 0,
        merged.taxMode ?? 'exempt',
        merged.gstPercent ?? 0,
        merged.gstin ?? '',
        merged.stateName ?? '',
        merged.updatedAt,
        merged.id,
      ],
    );
    if (!opts?.skipPersist) {
      this.store.persist();
    }
    return this.getSettings();
  }
}
