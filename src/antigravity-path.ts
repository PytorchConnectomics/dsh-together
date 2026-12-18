/** The desktop Electron executable can report a Node version but cannot serve `agy acp`. */
export function isAntigravityDesktop(path: string | undefined): boolean {
  return path !== undefined && /(?:^|[\\/])antigravity\.exe$/iu.test(path.trim())
}
