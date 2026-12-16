import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import StudyDocumentViewer from '../components/aula-ia/shared/StudyDocumentViewer';

describe('StudyDocumentViewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renderiza visor PDF con iframe, botón Ampliar, Abrir y Descargar', () => {
    const pdfDoc = {
      fileName: 'Modulo_1_Ciencia_Datos.pdf',
      mimeType: 'application/pdf',
      sourceType: 'file_pdf',
      sizeBytes: 112000,
      fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQ='
    };

    render(<StudyDocumentViewer doc={pdfDoc} />);

    expect(screen.getByText('Modulo_1_Ciencia_Datos.pdf')).toBeInTheDocument();
    const frame = screen.getByTitle('Visor PDF: Modulo_1_Ciencia_Datos.pdf');
    expect(frame).toBeInTheDocument();
    expect(frame).not.toHaveClass('is-expanded');

    fireEvent.click(screen.getByRole('button', { name: /Ampliar/i }));
    expect(frame).toHaveClass('is-expanded');

    expect(screen.getByRole('link', { name: /Abrir en pestaña/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Descargar/i })).toBeInTheDocument();
  });

  it('renderiza vista previa de imagen para archivos gráficos', () => {
    const imgDoc = {
      fileName: 'esquema_arquitectura.png',
      mimeType: 'image/png',
      sourceType: 'file_image',
      sizeBytes: 48000,
      fileDataUrl: 'data:image/png;base64,iVBORw0KGgo='
    };

    render(<StudyDocumentViewer doc={imgDoc} />);

    const img = screen.getByAltText('esquema_arquitectura.png');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', 'data:image/png;base64,iVBORw0KGgo=');
  });

  it('renderiza lector de texto completo con botón Copiar texto y Descargar .txt', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    const textDoc = {
      fileName: 'Lectura Unidad 1',
      mimeType: 'text/plain',
      sourceType: 'pasted_text',
      textContent: 'Contenido completo de lectura para el estudiante.'
    };

    render(<StudyDocumentViewer doc={textDoc} />);

    expect(screen.getByText('Contenido completo de lectura para el estudiante.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Copiar texto/i }));
    expect(writeText).toHaveBeenCalledWith('Contenido completo de lectura para el estudiante.');
    expect(screen.getByRole('button', { name: /Descargar \.txt/i })).toBeInTheDocument();
  });
});
