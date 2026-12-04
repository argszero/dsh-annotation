/**
 * 文件地址的读写。
 *
 * 右栏里的文件是按地址打开的，`dsh-resource://file/session/<会话>/<路径>`。批注
 * 记住的是同一句话里的路径，所以重新打开、换台机器、过几天再看，指的仍是同一个
 * 文件。这里只做字符串解析，不碰文件系统，拿一段地址就能测。
 *
 * 地址语法照宿主 `packages/util/workspace-path/src/file-address.ts`：每一段都做过
 * 组件编码，`:` 留作盘符原样。
 */

/** 一个文件在这套地址里的两段：属于哪个会话，路径怎么写。 */
export interface FileLocation {
  /** 解析路径时用哪个会话的工作区根；绝对地址没有会话，这里为空串。 */
  readonly sessionId: string
  /** 打开文件时的写法：工作区相对路径，或绝对路径。 */
  readonly path: string
}

/** 每一种文件地址都以此开头。 */
const FILE_PREFIX = 'dsh-resource://file/'

/**
 * 把一段地址读回它的两段。
 * @param address - 候选地址。
 * @returns 两侧都能用的地址；不是文件地址、段没编码好、或没有路径时返回 undefined。
 */
export function parseFileAddress(address: string): FileLocation | undefined {
  if (!address.startsWith(FILE_PREFIX)) return undefined
  const end = address.search(/[?#]/u)
  const body = address.slice(FILE_PREFIX.length, end === -1 ? undefined : end)
  const [scope, ...rest] = body.split('/')
  try {
    if (scope === 'session') {
      const [id, ...segments] = rest
      if (id === undefined || id === '' || segments.length === 0) return undefined
      return { sessionId: decodeURIComponent(id), path: segments.map(decodeURIComponent).join('/') }
    }
    if (scope === 'absolute') {
      // 空的第一段后面还有东西，是 UNC 路径的 `//`；单独一个空段则不是路径。
      const unc = rest[0] === '' && rest.length > 1
      const segments = (unc ? rest.slice(1) : rest).map(decodeURIComponent)
      if (segments.length === 0 || segments[0] === '') return undefined
      if (unc) return { sessionId: '', path: `//${segments.join('/')}` }
      const first = segments[0] as string
      const joined = segments.join('/')
      return { sessionId: '', path: /^[A-Za-z]:$/u.test(first) ? joined : `/${joined}` }
    }
    return undefined
  } catch {
    // decodeURIComponent 遇到坏转义会抛，坏地址一律当没地址。
    return undefined
  }
}

/**
 * 造一个会话内的文件地址，用来打开右栏。
 * @param sessionId - 解析路径用的会话。
 * @param path - 绝对路径或相对该会话工作区根的路径。
 * @returns `dsh-resource://file/session/<会话>/<路径>`。
 */
export function fileAddressOf(sessionId: string, path: string): string {
  const normalized = path.replace(/\\/gu, '/').replace(/^(?:\.\/)+/u, '')
  const segments = normalized.split('/').map(segment => encodeURIComponent(segment).replace(/%3A/giu, ':'))
  return `${FILE_PREFIX}session/${encodeURIComponent(sessionId)}/${segments.join('/')}`
}

/**
 * 路径最后一段，也就是文件名。
 * @param path - 任意写法的路径。
 * @returns 文件名，不含目录。
 */
export function fileNameOf(path: string): string {
  const normalized = path.replace(/\\/gu, '/')
  return normalized.slice(normalized.lastIndexOf('/') + 1)
}

/**
 * 文件名的小写扩展名，不带点。
 * @param path - 任意写法的路径。
 * @returns 扩展名；没有点或用点开头又没别的字符时返回空串。
 */
export function extensionOf(path: string): string {
  const name = fileNameOf(path)
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return ''
  return name.slice(dot + 1).toLowerCase()
}
