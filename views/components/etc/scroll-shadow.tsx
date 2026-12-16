import { compact } from 'lodash'
import React, { useRef, useEffect, useState } from 'react'
import { styled } from 'styled-components'

interface ScrollShadowProps {
  children: React.ReactNode
  className?: string
}

interface ScrollShadowState {
  $top: boolean
  $bottom: boolean
}

const Container = styled.div<ScrollShadowState>`
  transition: box-shadow 0.3s 0.1s;
  position: relative;
  box-shadow: ${({ $top, $bottom }) =>
    compact([
      $top && 'inset 0 18px 15px -20px #217dbb',
      $bottom && 'inset 0 -18px 15px -20px #217dbb;',
    ]).join(',')};
`

const TopSentinel = styled.div`
  position: sticky;
  left: 0;
  transform: translateY(4px);
`

// Pinned to the top of the scrollport, so it intersects whenever the content is rendered at all
// and its observer fires each time the content is skipped or rendered again.
const RenderProbe = styled.div`
  position: sticky;
  top: 0;
  left: 0;
`

const BottomSentinel = styled.div`
  position: sticky;
  left: 0;
  transform: translateY(-4px);
`

interface ScrollShadowProps {
  children: React.ReactNode
  className?: string
}

const ScrollShadow: React.FC<ScrollShadowProps> = ({ children, className }) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const topSentinelRef = useRef<HTMLDivElement>(null)
  const bottomSentinelRef = useRef<HTMLDivElement>(null)
  const probeRef = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(true)
  const [bottom, setBottom] = useState(true)
  // the container's own box still paints while its content is skipped, so a shadow kept from
  // before would glow on a pane nobody sees (e.g. at the edge of a hidden fleet deck)
  const [rendered, setRendered] = useState(true)

  // Observers live for the component's lifetime; setState already skips unchanged values, so
  // they need no current state and are not rebuilt each time a shadow toggles.
  useEffect(() => {
    const root = rootRef.current
    const topSentinel = topSentinelRef.current
    const bottomSentinel = bottomSentinelRef.current
    const probe = probeRef.current
    if (!root || !topSentinel || !bottomSentinel || !probe) {
      return
    }

    const options = {
      root,
    }
    // A sentinel whose content is skipped (e.g. a hidden fleet deck's `content-visibility: hidden`)
    // reports as not intersecting, which would light both shadows on a pane nobody sees and
    // leave them fading out as it slides in, so those entries are ignored.
    let skipped = false
    const track =
      (set: (value: boolean) => void) =>
      ([entry]: IntersectionObserverEntry[]) => {
        if (entry.target.checkVisibility?.() === false) {
          skipped = true
          return
        }
        set(entry.isIntersecting)
      }
    const topObserver = new IntersectionObserver(track(setTop), options)
    const bottomObserver = new IntersectionObserver(track(setBottom), options)
    const observeSentinels = () => {
      topObserver.observe(topSentinel)
      bottomObserver.observe(bottomSentinel)
    }

    // An observer only reports a change, and it already recorded the ignored "not intersecting":
    // a list that mounted hidden, or grew while hidden, and overflows when shown would get no
    // entry. Observing again once the content renders delivers a fresh entry for each sentinel.
    const probeObserver = new IntersectionObserver(([entry]) => {
      setRendered(entry.isIntersecting)
      if (!entry.isIntersecting || !skipped) {
        return
      }
      skipped = false
      topObserver.disconnect()
      bottomObserver.disconnect()
      observeSentinels()
    }, options)

    observeSentinels()
    probeObserver.observe(probe)

    return () => {
      topObserver.disconnect()
      bottomObserver.disconnect()
      probeObserver.disconnect()
    }
  }, [])

  return (
    <Container
      className={className}
      $top={rendered && !top}
      $bottom={rendered && !bottom}
      ref={rootRef}
    >
      <RenderProbe ref={probeRef} />
      <TopSentinel ref={topSentinelRef} />
      {children}
      <BottomSentinel ref={bottomSentinelRef} />
    </Container>
  )
}

export default ScrollShadow
