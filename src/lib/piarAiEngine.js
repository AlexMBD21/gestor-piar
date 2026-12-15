// Motor de Inteligencia Psicopedagógica (Barrel modularizado · 100% compatible)
export {
  extractYoutubeVideoId,
  sanitizeQuizQuestions,
  sanitizeInfographic,
  resolveSubjectDomain,
  buildDefaultYoutubeVideo,
  extractStudentPedagogicalProfile,
  computePiarAnalysisFingerprint
} from './ai/pedagogicalProfile';

export { buildFallbackInfographic } from './ai/domainFallbacks';

export { analyzeStudentPiarWithGemini } from './ai/piarAnalyzer';

export {
  evaluateLocalStudyDocumentCoherence,
  analyzeUniversityStudyDocumentWithGemini
} from './ai/studyDocumentAnalyzer';

export {
  generateAdaptivePackageWithGemini,
  hydrateCoherentPackage
} from './ai/packageGenerator';
