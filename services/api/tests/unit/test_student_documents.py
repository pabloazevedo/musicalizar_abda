"""Unitários: validação de documentos assinados do aluno."""

import pytest

from app.models.enums import StudentDocumentKind
from app.services.student_documents import KIND_LABEL_PT, kind_label


pytestmark = pytest.mark.unit


def test_document_kind_labels():
    assert "Ficha" in kind_label(StudentDocumentKind.REGISTRATION_FORM)
    assert "Prontuário" in kind_label(StudentDocumentKind.SOCIAL_RECORD)
    assert set(KIND_LABEL_PT) == set(StudentDocumentKind)
