import type { RootState } from 'views/redux/reducer-factory'

import { isEqual, omit } from 'lodash'
import React, {
  Children,
  forwardRef,
  memo,
  useImperativeHandle,
  useLayoutEffect,
  useState,
} from 'react'
import { useSelector } from 'react-redux'
import { css, keyframes, styled } from 'styled-components'

const slideOutLeft = keyframes`
  from { transform: translateX(0); }
  to { transform: translateX(-100%); }
`

const slideOutRight = keyframes`
  from { transform: translateX(0); }
  to { transform: translateX(100%); }
`

const PoiTabContents = styled.div`
  flex: 1 0 0;
  overflow: hidden;
  position: relative;
  display: flex;
  height: 100%;
  width: 100%;
  contain: layout;
`

const PoiTabChildPositioner = styled.div<{
  $transition?: boolean
  $animating?: boolean
  $left?: boolean
  $right?: boolean
  $active?: boolean
  $moving?: boolean
}>`
  display: flex;
  flex: 1;
  flex-direction: column;
  position: absolute;
  width: 100%;
  height: 100%;

  /* keeps repaints of one pane from reaching its siblings; the transform already makes the
     pane the containing block for fixed descendants, and the parent clips to the same box */
  contain: content;

  /* 2D at rest: a 3D transform would keep every hidden pane on its own GPU layer */
  transform: translateX(0);
  ${({ $transition, $animating, $left, $right }) =>
    $transition && $animating
      ? $left
        ? css`
            animation: ${slideOutLeft} 0.25s cubic-bezier(0.4, 0, 0.2, 1) forwards;
          `
        : $right &&
          css`
            animation: ${slideOutRight} 0.25s cubic-bezier(0.4, 0, 0.2, 1) forwards;
          `
      : $transition &&
        css`
          transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
        `}
  ${({ $moving }) =>
    $moving &&
    css`
      will-change: transform;
    `}
  ${({ $left, $right, $animating }) =>
    $animating
      ? css`
          pointer-events: none;
        `
      : $left
        ? css`
            transform: translateX(-100%);
            pointer-events: none;
          `
        : $right &&
          css`
            transform: translateX(100%);
            pointer-events: none;
          `}
  ${({ $active }) =>
    !$active &&
    css`
      /* keep inactive tabs mounted (plugins hold in-component state) but skip
         their rendering work; unlike display: none this preserves layout state
         so switching back is cheap */
      content-visibility: hidden;
    `}
`

const childrenKey = (children: React.ReactNode): string[] =>
  (
    Children.map(children, (child) =>
      React.isValidElement(child) ? String(child.key ?? '') : null,
    ) ?? []
  ).filter(Boolean) as string[]

const findChildByKey = (children: React.ReactNode, key: string): React.ReactNode =>
  (
    Children.map(children, (child) =>
      React.isValidElement(child) && child.key === key ? child : null,
    ) ?? []
  ).filter(Boolean)[0] ?? null

export interface TabContentsUnionHandle {
  childrenKey: () => string[]
  findChildByKey: (key: string) => React.ReactNode | null
}

interface Props {
  children: React.ReactNode
  activeTab: string
}

const TabContentsUnionInner = forwardRef<TabContentsUnionHandle, Props>(
  ({ children, activeTab }, ref) => {
    const enableTransition = useSelector(
      (state: RootState): boolean => state.config?.poi?.transition?.enable ?? true,
    )

    const [prevTab, setPrevTab] = useState<string | null>(null)

    useLayoutEffect(() => {
      if (!enableTransition) {
        setPrevTab(null)
        return undefined
      }
      return () => {
        setPrevTab(activeTab)
      }
    }, [activeTab, enableTransition])

    const handleAnimationEnd = (key: string, e: React.AnimationEvent<HTMLDivElement>) => {
      // animationend bubbles: an animation inside the pane must not end its slide early
      if (e.target !== e.currentTarget) return
      requestAnimationFrame(() => {
        setPrevTab((previous) => (previous === key ? null : previous))
      })
    }

    useImperativeHandle(
      ref,
      () => ({
        childrenKey: () => childrenKey(children),
        findChildByKey: (key: string) => findChildByKey(children, key),
      }),
      [children],
    )

    const activeKey =
      activeTab || (React.isValidElement(children) ? String(children.key ?? '') : '')

    let onTheLeft = true
    const content: React.ReactNode[] = []
    Children.forEach(children, (child) => {
      if (!React.isValidElement(child)) return
      const key = String(child.key ?? '')
      if (key === activeKey) onTheLeft = false
      content.push(
        <PoiTabChildPositioner
          key={key}
          className="poi-tab-child-positioner"
          $transition={(key === activeKey || key === prevTab) && enableTransition}
          $animating={key === prevTab && enableTransition}
          $active={key === activeKey || key === prevTab}
          $moving={enableTransition && prevTab != null && (key === activeKey || key === prevTab)}
          $left={key !== activeKey && onTheLeft}
          $right={key !== activeKey && !onTheLeft}
          onAnimationEnd={(e) => handleAnimationEnd(key, e)}
        >
          {child}
        </PoiTabChildPositioner>,
      )
    })

    return <PoiTabContents className="poi-tab-contents">{content}</PoiTabContents>
  },
)

TabContentsUnionInner.displayName = 'TabContentsUnion'

const propsAreEqual = (prev: Props, next: Props): boolean =>
  isEqual(omit(prev, ['children']), omit(next, ['children'])) &&
  isEqual(childrenKey(prev.children), childrenKey(next.children))

export const TabContentsUnion = memo(TabContentsUnionInner, propsAreEqual)
