import CollaborativeSection from '../../ui/CollaborativeSection';

const DEFAULT_ACTORS = [
  {
    actor: 'FAMILIA, CUIDADORES O CON QUIENES VIVE',
    universityLabel: 'ESTUDIANTE',
    icon: 'family_restroom',
    universityIcon: 'person',
    acciones: '',
    estrategias: ''
  },
  {
    actor: 'DOCENTES',
    universityLabel: 'DOCENTES',
    icon: 'school',
    universityIcon: 'school',
    acciones: '',
    estrategias: ''
  },
  {
    actor: 'DIRECTIVOS',
    universityLabel: 'COORDINACIÓN DE PROGRAMA',
    icon: 'account_balance',
    universityIcon: 'account_balance',
    acciones: '',
    estrategias: ''
  },
  {
    actor: 'ADMINISTRATIVOS',
    universityLabel: 'BIENESTAR UNIVERSITARIO',
    icon: 'badge',
    universityIcon: 'volunteer_activism',
    acciones: '',
    estrategias: ''
  },
  {
    actor: 'PARES (Sus compañeros)',
    universityLabel: 'PARES (Compañeros de programa)',
    icon: 'groups',
    universityIcon: 'groups',
    acciones: '',
    estrategias: ''
  }
];

export default function PmiTable({ list, studentData, onUpdate, isUniversityPiar = false }) {
  const rawList = list || studentData?.anexo2?.pmiRecomendaciones || [];

  // Garantizar siempre los 5 actores oficiales requeridos por el MEN Decreto 1421 (preservando la clave actor para PreviewTab)
  const recommendations = DEFAULT_ACTORS.map(defaultItem => {
    const existing = rawList.find(r => {
      const normalized = r?.actor ? r.actor.trim().toUpperCase() : '';
      return (
        normalized === defaultItem.actor.toUpperCase() ||
        normalized === defaultItem.universityLabel.toUpperCase() ||
        (defaultItem.universityLabel === 'ESTUDIANTE' && normalized.startsWith('ESTUDIANTE'))
      );
    });
    return existing ? { ...defaultItem, ...existing, actor: defaultItem.actor } : defaultItem;
  });

  const handleChange = (actor, field, value) => {
    const updated = recommendations.map(item => {
      const next = item.actor === actor ? { ...item, [field]: value } : item;
      return {
        actor: next.actor,
        acciones: next.acciones || '',
        estrategias: next.estrategias || ''
      };
    });
    if (typeof onUpdate === 'function') {
      if (onUpdate.length >= 3) {
        onUpdate('anexo2', 'pmiRecomendaciones', updated);
      } else {
        onUpdate(updated);
      }
    }
  };

  return (
    <CollaborativeSection sectionKey="anexo2-pmi" className="print-page">
      <div className="card-title-container">
        <h3 className="card-title">
          7. Recomendaciones para el Plan de Mejoramiento Institucional (PMI)
        </h3>
      </div>
      <p className="card-description no-print" style={{ marginBottom: 16 }}>
        {isUniversityPiar
          ? 'Recomendaciones dirigidas a los distintos actores de la comunidad universitaria (Estudiante, Docentes, Coordinación de Programa, Bienestar Universitario y Pares) para la eliminación de barreras y el fortalecimiento de la permanencia académica.'
          : 'Recomendaciones dirigidas a los distintos actores de la comunidad educativa para la eliminación de barreras y la creación de procesos para la participación, el aprendizaje y el progreso.'}
      </p>

      <div className="table-wrapper mobile-card-table-wrapper">
        <table className="custom-table" id="tabla-pmi-recomendaciones">
          <thead>
            <tr>
              <th style={{ width: '25%' }}>ACTORES</th>
              <th style={{ width: '35%' }}>ACCIONES</th>
              <th style={{ width: '40%' }}>ESTRATEGIAS A IMPLEMENTAR</th>
            </tr>
          </thead>
          <tbody id="tbody-pmi-recomendaciones">
            {recommendations.map(item => (
              <tr key={item.actor}>
                <td data-label="Actor" style={{ fontWeight: 700, fontSize: '0.82rem', verticalAlign: 'top', paddingTop: '14px', color: 'var(--text-main)' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <span className="pmi-actor-icon-well no-print" aria-hidden="true">
                      <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                        {isUniversityPiar ? item.universityIcon || 'person' : item.icon || 'person'}
                      </span>
                    </span>
                    <span style={{ lineHeight: 1.35, paddingTop: '4px' }}>
                      {isUniversityPiar ? item.universityLabel : item.actor}
                    </span>
                  </div>
                </td>
                <td data-label="Acciones">
                  <textarea
                    className="table-textarea"
                    rows="3"
                    style={{ minHeight: '68px', resize: 'vertical' }}
                    value={item.acciones || ''}
                    onChange={e => handleChange(item.actor, 'acciones', e.target.value)}
                    placeholder="Acciones requeridas..."
                  />
                </td>
                <td data-label="Estrategias a implementar">
                  <textarea
                    className="table-textarea"
                    rows="3"
                    style={{ minHeight: '68px', resize: 'vertical' }}
                    value={item.estrategias || ''}
                    onChange={e => handleChange(item.actor, 'estrategias', e.target.value)}
                    placeholder="Estrategias a implementar..."
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CollaborativeSection>
  );
}
