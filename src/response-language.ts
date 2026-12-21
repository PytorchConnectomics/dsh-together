/** Shared by lead turns, handoffs and delegated work, including resumed sessions. */
const ENGLISH = 'Use English for all replies, progress updates, reports, notes and team messages, even if earlier turns used another language.'
export const ENGLISH_OUTPUT = ENGLISH + ' Briefly describe each tool call in English before making it.'
export const MEMBER_OUTPUT = ENGLISH + ' Skip routine tool narration. Report the result with evidence or the specific blocker.'
export const STUDY_OUTPUT = ENGLISH + ' Skip routine tool narration. The DSH turn summary replaces startup checks. Use the supplied MCP signatures directly. Skip skill files, schema JSON, roster, notes and history reads unless required, missing or stale.'
