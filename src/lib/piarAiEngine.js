// Motor de Inteligencia Psicopedagógica (Barrel modularizado · 100% compatible)
export {
  extractYoutubeVideoId,
  sanitizeQuizQuestions,
  resolveSubjectDomain,
  buildDefaultYoutubeVideo,
  extractStudentPedagogicalProfile,
  computePiarAnalysisFingerprint
} from './ai/pedagogicalProfile';

export { analyzeStudentPiarWithGemini } from './ai/piarAnalyzer';

export {
  evaluateLocalStudyDocumentCoherence,
  analyzeUniversityStudyDocumentWithGemini
} from './ai/studyDocumentAnalyzer';

export {
  generateAdaptivePackageWithGemini,
  hydrateCoherentPackage
} from './ai/packageGenerator';
