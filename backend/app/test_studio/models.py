"""Normalized SQLAlchemy ORM models for ExamRank Test Studio (student-focused B2C SaaS)."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "ts_users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    auth_provider: Mapped[str] = mapped_column(String(32), nullable=False, default="email")
    google_sub: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    role: Mapped[str] = mapped_column(String(24), nullable=False, default="student")  # student | reviewer | admin
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    profile: Mapped["StudentProfile | None"] = relationship(back_populates="user", uselist=False, cascade="all, delete-orphan")


class StudentProfile(Base):
    __tablename__ = "ts_student_profiles"

    user_id: Mapped[int] = mapped_column(ForeignKey("ts_users.id", ondelete="CASCADE"), primary_key=True)
    display_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    preferred_exam_code: Mapped[str | None] = mapped_column(String(48), nullable=True, index=True)
    target_rank: Mapped[int | None] = mapped_column(Integer, nullable=True)
    target_college_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    preferred_language: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    dpdp_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_minor: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    guardian_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    retention_days: Mapped[int] = mapped_column(Integer, nullable=False, default=365)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user: Mapped[User] = relationship(back_populates="profile")


class StudioExamination(Base):
    __tablename__ = "ts_examinations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    short_name: Mapped[str] = mapped_column(String(64), nullable=False)
    conducting_body: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    daily_test_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    patterns: Mapped[list["ExaminationPattern"]] = relationship(back_populates="examination", cascade="all, delete-orphan")
    subjects: Mapped[list["Subject"]] = relationship(back_populates="examination", cascade="all, delete-orphan")


class ExaminationPattern(Base):
    __tablename__ = "ts_examination_patterns"
    __table_args__ = (
        UniqueConstraint("examination_id", "exam_year", "config_version", name="uq_pattern_exam_year_ver"),
        Index("idx_pattern_lookup", "examination_id", "verification_status", "exam_year"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    examination_id: Mapped[int] = mapped_column(ForeignKey("ts_examinations.id", ondelete="CASCADE"), nullable=False)
    exam_year: Mapped[int] = mapped_column(Integer, nullable=False)
    config_version: Mapped[str] = mapped_column(String(32), nullable=False)
    verification_status: Mapped[str] = mapped_column(String(24), nullable=False, default="unverified")  # verified | unverified | disabled
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    maximum_marks: Mapped[float] = mapped_column(Float, nullable=False)
    negative_marking_summary: Mapped[str] = mapped_column(String(255), nullable=False)
    partial_marking_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sectional_timing_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    optional_questions_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    supported_languages_json: Mapped[str] = mapped_column(Text, nullable=False, default='["en"]')
    instructions_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    sections_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    question_types_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    marking_scheme_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    official_source_urls_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    verified_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    examination: Mapped[StudioExamination] = relationship(back_populates="patterns")


class Subject(Base):
    __tablename__ = "ts_subjects"
    __table_args__ = (UniqueConstraint("examination_id", "code", name="uq_subject_exam_code"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    examination_id: Mapped[int] = mapped_column(ForeignKey("ts_examinations.id", ondelete="CASCADE"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    blueprint_subject_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    examination: Mapped[StudioExamination] = relationship(back_populates="subjects")
    chapters: Mapped[list["Chapter"]] = relationship(back_populates="subject", cascade="all, delete-orphan")


class Chapter(Base):
    __tablename__ = "ts_chapters"
    __table_args__ = (UniqueConstraint("subject_id", "code", name="uq_chapter_subject_code"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("ts_subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(80), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    syllabus_weight: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    class_level: Mapped[str | None] = mapped_column(String(32), nullable=True)
    is_official: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    subject: Mapped[Subject] = relationship(back_populates="chapters")
    topics: Mapped[list["Topic"]] = relationship(back_populates="chapter", cascade="all, delete-orphan")


class Topic(Base):
    __tablename__ = "ts_topics"
    __table_args__ = (UniqueConstraint("chapter_id", "code", name="uq_topic_chapter_code"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    chapter_id: Mapped[int] = mapped_column(ForeignKey("ts_chapters.id", ondelete="CASCADE"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(80), nullable=False)
    name: Mapped[str] = mapped_column(String(220), nullable=False)
    learning_objectives: Mapped[str | None] = mapped_column(Text, nullable=True)

    chapter: Mapped[Chapter] = relationship(back_populates="topics")


class QuestionGroup(Base):
    __tablename__ = "ts_question_groups"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    examination_id: Mapped[int] = mapped_column(ForeignKey("ts_examinations.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_id: Mapped[int | None] = mapped_column(ForeignKey("ts_subjects.id", ondelete="SET NULL"), nullable=True)
    group_type: Mapped[str] = mapped_column(String(32), nullable=False)  # passage | case_study | di_set | lr_set | diagram
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    stimulus_text: Mapped[str] = mapped_column(Text, nullable=False)
    stimulus_data_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    language: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Question(Base):
    __tablename__ = "ts_questions"
    __table_args__ = (
        Index("idx_q_retrieval", "examination_id", "subject_id", "chapter_id", "validation_status", "question_type"),
        Index("idx_q_hash", "normalized_text_hash"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    public_uid: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    examination_id: Mapped[int] = mapped_column(ForeignKey("ts_examinations.id", ondelete="CASCADE"), nullable=False)
    subject_id: Mapped[int] = mapped_column(ForeignKey("ts_subjects.id", ondelete="CASCADE"), nullable=False)
    chapter_id: Mapped[int] = mapped_column(ForeignKey("ts_chapters.id", ondelete="CASCADE"), nullable=False)
    topic_id: Mapped[int | None] = mapped_column(ForeignKey("ts_topics.id", ondelete="SET NULL"), nullable=True)
    group_id: Mapped[int | None] = mapped_column(ForeignKey("ts_question_groups.id", ondelete="SET NULL"), nullable=True)
    question_type: Mapped[str] = mapped_column(String(32), nullable=False)
    language: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    diagram_table_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    correct_answer_json: Mapped[str] = mapped_column(Text, nullable=False)
    detailed_solution: Mapped[str] = mapped_column(Text, nullable=False)
    solution_steps_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    max_marks: Mapped[float] = mapped_column(Float, nullable=False, default=4.0)
    negative_marks: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    partial_marking_rules_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    expected_time_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=90)
    ai_estimated_difficulty: Mapped[str] = mapped_column(String(16), nullable=False, default="medium")
    empirical_difficulty: Mapped[float | None] = mapped_column(Float, nullable=True)
    usage_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    correct_attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reported_error_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    provenance: Mapped[str] = mapped_column(String(32), nullable=False, default="ai")
    generation_model: Mapped[str | None] = mapped_column(String(80), nullable=True)
    source_reference: Mapped[str | None] = mapped_column(String(500), nullable=True)
    source_dated_at: Mapped[str | None] = mapped_column(String(32), nullable=True)
    licensing_status: Mapped[str] = mapped_column(String(32), nullable=False, default="original_ai")
    validation_status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    normalized_text_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    embedding_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    options: Mapped[list["QuestionOption"]] = relationship(back_populates="question", cascade="all, delete-orphan")
    validations: Mapped[list["QuestionValidation"]] = relationship(back_populates="question", cascade="all, delete-orphan")


class QuestionOption(Base):
    __tablename__ = "ts_question_options"
    __table_args__ = (UniqueConstraint("question_id", "option_key", name="uq_option_question_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("ts_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    option_key: Mapped[str] = mapped_column(String(8), nullable=False)
    option_text: Mapped[str] = mapped_column(Text, nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_position_sensitive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    question: Mapped[Question] = relationship(back_populates="options")


class QuestionValidation(Base):
    __tablename__ = "ts_question_validations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("ts_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    validator_type: Mapped[str] = mapped_column(String(32), nullable=False)  # schema | sympy | secondary_solver | duplicate | human
    status: Mapped[str] = mapped_column(String(24), nullable=False)  # passed | failed | needs_review
    confidence_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    evidence_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    validated_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    question: Mapped[Question] = relationship(back_populates="validations")


class TestBlueprint(Base):
    __tablename__ = "ts_test_blueprints"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("ts_users.id", ondelete="SET NULL"), nullable=True, index=True)
    examination_id: Mapped[int] = mapped_column(ForeignKey("ts_examinations.id", ondelete="CASCADE"), nullable=False)
    pattern_id: Mapped[int | None] = mapped_column(ForeignKey("ts_examination_patterns.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    test_type: Mapped[str] = mapped_column(String(48), nullable=False)
    mode: Mapped[str] = mapped_column(String(32), nullable=False)  # official_pattern | custom_practice
    config_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class TestPaper(Base):
    __tablename__ = "ts_test_papers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    public_uid: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    blueprint_id: Mapped[int] = mapped_column(ForeignKey("ts_test_blueprints.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("ts_users.id", ondelete="SET NULL"), nullable=True, index=True)
    examination_id: Mapped[int] = mapped_column(ForeignKey("ts_examinations.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    mode: Mapped[str] = mapped_column(String(32), nullable=False)
    test_type: Mapped[str] = mapped_column(String(48), nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_official_pattern_eligible: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    maximum_marks: Mapped[float] = mapped_column(Float, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    language: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="generating")
    shortage_report_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    pdf_storage_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    answer_pdf_storage_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class TestQuestion(Base):
    __tablename__ = "ts_test_questions"
    __table_args__ = (UniqueConstraint("test_paper_id", "question_number", name="uq_paper_qnum"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    test_paper_id: Mapped[int] = mapped_column(ForeignKey("ts_test_papers.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("ts_questions.id", ondelete="CASCADE"), nullable=False)
    section_name: Mapped[str] = mapped_column(String(120), nullable=False)
    question_number: Mapped[int] = mapped_column(Integer, nullable=False)
    max_marks: Mapped[float] = mapped_column(Float, nullable=False)
    negative_marks: Mapped[float] = mapped_column(Float, nullable=False)
    partial_marking_rules_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class TestAttempt(Base):
    __tablename__ = "ts_test_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    test_paper_id: Mapped[int] = mapped_column(ForeignKey("ts_test_papers.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("ts_users.id", ondelete="SET NULL"), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="in_progress")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    time_spent_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    maximum_marks: Mapped[float | None] = mapped_column(Float, nullable=True)
    accuracy_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    attempt_rate_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    score_summary_json: Mapped[str | None] = mapped_column(Text, nullable=True)


class StudentAnswer(Base):
    __tablename__ = "ts_student_answers"
    __table_args__ = (UniqueConstraint("attempt_id", "test_question_id", name="uq_attempt_tq"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    attempt_id: Mapped[int] = mapped_column(ForeignKey("ts_test_attempts.id", ondelete="CASCADE"), nullable=False, index=True)
    test_question_id: Mapped[int] = mapped_column(ForeignKey("ts_test_questions.id", ondelete="CASCADE"), nullable=False)
    question_id: Mapped[int] = mapped_column(ForeignKey("ts_questions.id", ondelete="CASCADE"), nullable=False)
    submitted_answer_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_marked_for_review: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    time_spent_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    marks_awarded: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    negative_deducted: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    partial_awarded: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class TestAnalytics(Base):
    __tablename__ = "ts_test_analytics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    attempt_id: Mapped[int] = mapped_column(ForeignKey("ts_test_attempts.id", ondelete="CASCADE"), unique=True, nullable=False)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("ts_users.id", ondelete="SET NULL"), nullable=True, index=True)
    examination_id: Mapped[int] = mapped_column(ForeignKey("ts_examinations.id", ondelete="CASCADE"), nullable=False)
    subject_breakdown_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    chapter_breakdown_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    topic_breakdown_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    ai_recommendations_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    predicted_rank_estimate_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class ChapterMastery(Base):
    __tablename__ = "ts_chapter_mastery"
    __table_args__ = (UniqueConstraint("user_id", "chapter_id", name="uq_user_chapter_mastery"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("ts_users.id", ondelete="CASCADE"), nullable=False, index=True)
    examination_id: Mapped[int] = mapped_column(ForeignKey("ts_examinations.id", ondelete="CASCADE"), nullable=False)
    chapter_id: Mapped[int] = mapped_column(ForeignKey("ts_chapters.id", ondelete="CASCADE"), nullable=False)
    attempts_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    correct_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    accuracy_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    avg_time_seconds: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    mastery_level: Mapped[str] = mapped_column(String(24), nullable=False, default="unassessed")
    last_practiced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class MistakeNotebookEntry(Base):
    __tablename__ = "ts_mistake_notebook"
    __table_args__ = (UniqueConstraint("user_id", "question_id", name="uq_mistake_user_q"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("ts_users.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("ts_questions.id", ondelete="CASCADE"), nullable=False)
    examination_id: Mapped[int] = mapped_column(ForeignKey("ts_examinations.id", ondelete="CASCADE"), nullable=False)
    chapter_id: Mapped[int] = mapped_column(ForeignKey("ts_chapters.id", ondelete="CASCADE"), nullable=False)
    last_attempt_id: Mapped[int | None] = mapped_column(ForeignKey("ts_test_attempts.id", ondelete="SET NULL"), nullable=True)
    mistake_category: Mapped[str | None] = mapped_column(String(64), nullable=True)
    student_corrected_tag: Mapped[str | None] = mapped_column(String(64), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    mistake_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    mastered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    next_review_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    ease_factor: Mapped[float] = mapped_column(Float, nullable=False, default=2.5)
    interval_days: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class Bookmark(Base):
    __tablename__ = "ts_bookmarks"
    __table_args__ = (UniqueConstraint("user_id", "question_id", name="uq_bookmark_user_q"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("ts_users.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("ts_questions.id", ondelete="CASCADE"), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Subscription(Base):
    __tablename__ = "ts_subscriptions"
    __table_args__ = (
        Index(
            "uq_ts_single_active_sub_per_user",
            "user_id",
            unique=True,
            sqlite_where=text("status IN ('active', 'past_due', 'cancelled')"),
            postgresql_where=text("status IN ('active', 'past_due', 'cancelled')"),
        ),
        Index("idx_sub_exam_status", "examination_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("ts_users.id", ondelete="CASCADE"), nullable=False, index=True)
    examination_id: Mapped[int | None] = mapped_column(
        ForeignKey("ts_examinations.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    pending_examination_id: Mapped[int | None] = mapped_column(
        ForeignKey("ts_examinations.id", ondelete="SET NULL"),
        nullable=True,
    )
    plan_code: Mapped[str] = mapped_column(String(48), nullable=False, default="examrank_ai_pro")
    plan_name: Mapped[str] = mapped_column(String(80), nullable=False, default="ExamRank AI Pro")
    amount_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=49)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    billing_cycle: Mapped[str] = mapped_column(String(24), nullable=False, default="monthly")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="created", index=True)
    razorpay_subscription_id: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True)
    razorpay_payment_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    razorpay_plan_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    current_period_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    current_period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    next_billing_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancel_at_period_end: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_legacy_all_exam: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    exam_switch_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class DailyTestAllowance(Base):
    __tablename__ = "ts_daily_test_allowances"
    __table_args__ = (
        UniqueConstraint("user_id", "examination_id", "ist_date", name="uq_daily_test_user_exam_ist_date"),
        Index("idx_daily_test_lookup", "ist_date", "examination_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("ts_users.id", ondelete="CASCADE"), nullable=False, index=True)
    examination_id: Mapped[int] = mapped_column(ForeignKey("ts_examinations.id", ondelete="CASCADE"), nullable=False, index=True)
    ist_date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)  # YYYY-MM-DD in Asia/Kolkata
    daily_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    completed_tests: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reserved_tests: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class Payment(Base):
    __tablename__ = "ts_payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("ts_users.id", ondelete="CASCADE"), nullable=False, index=True)
    subscription_id: Mapped[int | None] = mapped_column(ForeignKey("ts_subscriptions.id", ondelete="SET NULL"), nullable=True)
    razorpay_order_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    razorpay_payment_id: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True)
    razorpay_signature: Mapped[str | None] = mapped_column(String(255), nullable=True)
    amount_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=49)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="created")
    webhook_event_id: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    refund_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    refunded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class UsageAllowance(Base):
    __tablename__ = "ts_usage_allowances"
    __table_args__ = (UniqueConstraint("user_id", "period_start", name="uq_usage_user_period"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("ts_users.id", ondelete="CASCADE"), nullable=False, index=True)
    period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    fresh_ai_questions_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=120)
    fresh_ai_questions_used: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fresh_ai_questions_reserved: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    regenerations_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=20)
    regenerations_used: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    explanations_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=80)
    explanations_used: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    bank_practice_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=2500)
    bank_practice_used: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class AIUsageLog(Base):
    __tablename__ = "ts_ai_usage_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("ts_users.id", ondelete="SET NULL"), nullable=True, index=True)
    job_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    model: Mapped[str] = mapped_column(String(80), nullable=False)
    operation: Mapped[str] = mapped_column(String(48), nullable=False)
    prompt_tokens: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completion_tokens: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    estimated_cost_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="success")
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class QuestionReport(Base):
    __tablename__ = "ts_question_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("ts_users.id", ondelete="SET NULL"), nullable=True, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("ts_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    test_paper_id: Mapped[int | None] = mapped_column(ForeignKey("ts_test_papers.id", ondelete="SET NULL"), nullable=True)
    reason: Mapped[str] = mapped_column(String(64), nullable=False)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="open")  # open | confirmed_defect | dismissed
    replacement_issued: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    resolved_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class AuditLog(Base):
    __tablename__ = "ts_audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("ts_users.id", ondelete="SET NULL"), nullable=True, index=True)
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    resource_type: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    metadata_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class AnalyticsEvent(Base):
    """PII-free privacy-conscious funnel & engagement ledger (no user_id, email, or IP stored)."""

    __tablename__ = "ts_analytics_events"
    __table_args__ = (Index("idx_analytics_event_ist_date", "event_name", "ist_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event_name: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    examination_code: Mapped[str | None] = mapped_column(String(48), nullable=True, index=True)
    ist_date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    metadata_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
