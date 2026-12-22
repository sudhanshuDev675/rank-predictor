-- Built into the read-only college dataset, never run against student data.
CREATE INDEX IF NOT EXISTS idx_ocr_version_exam
    ON opening_closing_ranks(version_id, examination_id);
CREATE INDEX IF NOT EXISTS idx_ocr_history
    ON opening_closing_ranks(
        institution_id, programme_id, examination_id, authority_id, category_id,
        quota_id, seat_pool_id, rank_type, round_id
    ) WHERE is_preparatory = 0;
