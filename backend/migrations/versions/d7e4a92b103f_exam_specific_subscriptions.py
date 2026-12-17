"""exam_specific_subscriptions

Revision ID: d7e4a92b103f
Revises: c034f442ff97
Create Date: 2026-12-17 09:58:00.000000
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "d7e4a92b103f"
down_revision = "c034f442ff97"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("ts_examinations", schema=None) as batch_op:
        batch_op.add_column(sa.Column("daily_test_limit", sa.Integer(), nullable=False, server_default="10"))

    with op.batch_alter_table("ts_subscriptions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("examination_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("pending_examination_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("razorpay_payment_id", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("next_billing_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("is_legacy_all_exam", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("exam_switch_requested_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.create_foreign_key(
            "fk_sub_exam_id",
            "ts_examinations",
            ["examination_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        batch_op.create_foreign_key(
            "fk_sub_pending_exam_id",
            "ts_examinations",
            ["pending_examination_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index(batch_op.f("ix_ts_subscriptions_examination_id"), ["examination_id"], unique=False)
        batch_op.create_index("idx_sub_exam_status", ["examination_id", "status"], unique=False)

    op.create_index(
        "uq_ts_single_active_sub_per_user",
        "ts_subscriptions",
        ["user_id"],
        unique=True,
        sqlite_where=sa.text("status IN ('active', 'past_due', 'cancelled')"),
        postgresql_where=sa.text("status IN ('active', 'past_due', 'cancelled')"),
    )

    # Preserve existing active/cancelled paid subscribers purchased before exam-specific launch
    op.execute(
        sa.text(
            "UPDATE ts_subscriptions SET is_legacy_all_exam = true, "
            "next_billing_at = current_period_end "
            "WHERE examination_id IS NULL AND status IN ('active', 'cancelled')"
        )
    )

    op.create_table(
        "ts_daily_test_allowances",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("examination_id", sa.Integer(), nullable=False),
        sa.Column("ist_date", sa.String(length=10), nullable=False),
        sa.Column("daily_limit", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("completed_tests", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reserved_tests", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["examination_id"], ["ts_examinations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["ts_users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "examination_id", "ist_date", name="uq_daily_test_user_exam_ist_date"),
    )
    with op.batch_alter_table("ts_daily_test_allowances", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_ts_daily_test_allowances_user_id"), ["user_id"], unique=False)
        batch_op.create_index(batch_op.f("ix_ts_daily_test_allowances_examination_id"), ["examination_id"], unique=False)
        batch_op.create_index(batch_op.f("ix_ts_daily_test_allowances_ist_date"), ["ist_date"], unique=False)
        batch_op.create_index("idx_daily_test_lookup", ["ist_date", "examination_id"], unique=False)


def downgrade() -> None:
    op.drop_table("ts_daily_test_allowances")
    op.drop_index("uq_ts_single_active_sub_per_user", table_name="ts_subscriptions")
    with op.batch_alter_table("ts_subscriptions", schema=None) as batch_op:
        batch_op.drop_index("idx_sub_exam_status")
        batch_op.drop_index(batch_op.f("ix_ts_subscriptions_examination_id"))
        batch_op.drop_constraint("fk_sub_pending_exam_id", type_="foreignkey")
        batch_op.drop_constraint("fk_sub_exam_id", type_="foreignkey")
        batch_op.drop_column("exam_switch_requested_at")
        batch_op.drop_column("is_legacy_all_exam")
        batch_op.drop_column("next_billing_at")
        batch_op.drop_column("razorpay_payment_id")
        batch_op.drop_column("pending_examination_id")
        batch_op.drop_column("examination_id")

    with op.batch_alter_table("ts_examinations", schema=None) as batch_op:
        batch_op.drop_column("daily_test_limit")
