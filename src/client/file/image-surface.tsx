/**
 * 图片的那张视图：把图放进来，在上面拉一个框。
 *
 * 图片里没有可选的文字，也没有页，所以只有一个位置：框按图宽图高的比例记下来。
 * 空框不等于没用——它仍然指着同一块地方，换台机器、换个缩放都还指着那一块。
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Annotation } from '../model.ts'
import { boxIsUsable, percentRectOf, type Frame, type SurfaceProps } from './surface.ts'

/** 图片表面多要的一样：图的来源。 */
export interface ImageSurfaceProps extends SurfaceProps {
  /** 一份可以直接放进 `<img>` 的地址，通常是 Blob URL。 */
  readonly src: string
}

/** 正在拉的那个框，坐标相对于图。 */
interface Dragging {
  readonly from: { readonly x: number; readonly y: number }
  readonly to: { readonly x: number; readonly y: number }
}

/**
 * 画出一张图。
 * @param props - 图的地址、已记下的批注。
 * @returns 图，以及盖在它上面的一层框。
 */
export function ImageSurface({ t, path, marks, capture, scrollportRef, src }: ImageSurfaceProps): ReactNode {
  const frame = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState<Dragging>()
  const boxes = useMemo(() => marks.flatMap(mark =>
    mark.anchor.kind === 'region' ? [mark.anchor.rect] : []), [marks])

  useEffect(() => {
    if (dragging === undefined) return
    const release = (): void => { setDragging(undefined) }
    window.addEventListener('pointerup', release)
    return () => { window.removeEventListener('pointerup', release) }
  }, [dragging !== undefined])

  /** 指针落在图上的位置，相对于这张图。 */
  const pointOf = (event: React.PointerEvent): { x: number; y: number } => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  const finish = (element: HTMLElement): void => {
    if (dragging === undefined) return
    const rect = percentRectOf(
      { left: Math.min(dragging.from.x, dragging.to.x), top: Math.min(dragging.from.y, dragging.to.y),
        width: Math.abs(dragging.to.x - dragging.from.x), height: Math.abs(dragging.to.y - dragging.from.y) },
      element.getBoundingClientRect(),
    )
    setDragging(undefined)
    if (!boxIsUsable(rect)) return
    capture({ anchor: { kind: 'region', path, page: 1, rect, inside: [] }, label: `${path} 第 1 页` })
  }

  return <div className="dsh-annotation-image" ref={scrollportRef}>
    <div className="dsh-annotation-image__frame" ref={frame}>
      <img src={src} alt={path} draggable={false} />
      <div className="dsh-annotation-image__surface"
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          const point = pointOf(event)
          setDragging({ from: point, to: point })
        }}
        onPointerMove={(event) => {
          if (dragging === undefined) return
          setDragging({ from: dragging.from, to: pointOf(event) })
        }}
        onPointerUp={(event) => { finish(event.currentTarget as HTMLElement) }}>
        {boxes.map((box, index) => <div key={index} className="dsh-annotation-box"
          style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }} />)}
        {dragging === undefined ? null : <div className="dsh-annotation-box dsh-annotation-box--live"
          style={liveStyle(dragging)} />}
      </div>
    </div>
    <div className="dsh-annotation-hint">{t('file.box')}</div>
  </div>
}

/** 正在拉的那个框在屏幕上的样子。 */
function liveStyle(dragging: Dragging): { left: string; top: string; width: string; height: string } {
  const left = Math.min(dragging.from.x, dragging.to.x)
  const top = Math.min(dragging.from.y, dragging.to.y)
  const width = Math.abs(dragging.to.x - dragging.from.x)
  const height = Math.abs(dragging.to.y - dragging.from.y)
  return { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` }
}

/** 一块可见区域，主要给测试与调用方对齐类型用。 */
export type ImageFrame = Frame
