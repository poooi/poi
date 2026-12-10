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
  const [top, setTop] = useState(true)
  const [bottom, setBottom] = useState(true)

  // Observers live for the component's lifetime; setState already skips unchanged values, so
  // they need no current state and are not rebuilt each time a shadow toggles.
  useEffect(() => {
    if (!rootRef.current || !topSentinelRef.current || !bottomSentinelRef.current) {
      return
    }

    const options = {
      root: rootRef.current,
    }
    const topObserver = new IntersectionObserver(([entry]) => setTop(entry.isIntersecting), options)
    const bottomObserver = new IntersectionObserver(
      ([entry]) => setBottom(entry.isIntersecting),
      options,
    )

    topObserver.observe(topSentinelRef.current)
    bottomObserver.observe(bottomSentinelRef.current)

    return () => {
      topObserver.disconnect()
      bottomObserver.disconnect()
    }
  }, [])

  return (
    <Container className={className} $top={!top} $bottom={!bottom} ref={rootRef}>
      <TopSentinel ref={topSentinelRef} />
      {children}
      <BottomSentinel ref={bottomSentinelRef} />
    </Container>
  )
}

export default ScrollShadow
