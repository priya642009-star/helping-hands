import {
  useEffect,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
} from 'react'

export type Location = {
  pathname: string
  search: string
  hash: string
  query: URLSearchParams
}

function readLocation(): Location {
  return {
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
    query: new URLSearchParams(window.location.search),
  }
}

export function navigate(
  to: string,
  options: { replace?: boolean } = {},
): void {
  if (options.replace) window.history.replaceState({}, '', to)
  else window.history.pushState({}, '', to)
  window.dispatchEvent(new Event('hh:navigate'))
  if (!to.includes('#')) window.scrollTo(0, 0)
}

export function useLocation(): Location {
  const [location, setLocation] = useState<Location>(readLocation)
  useEffect(() => {
    const onChange = () => setLocation(readLocation())
    window.addEventListener('popstate', onChange)
    window.addEventListener('hh:navigate', onChange)
    return () => {
      window.removeEventListener('popstate', onChange)
      window.removeEventListener('hh:navigate', onChange)
    }
  }, [])
  return location
}

export function scrollToSection(id: string): void {
  const element = document.getElementById(id)
  if (element) {
    element.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.history.replaceState({}, '', `/#${id}`)
  }
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }

export function Link({ to, children, onClick, ...rest }: LinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) return
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }
    if (
      to.startsWith('http') ||
      to.startsWith('/api/') ||
      rest.download !== undefined ||
      rest.target === '_blank'
    ) {
      return
    }
    event.preventDefault()
    navigate(to)
  }
  return (
    <a href={to} {...rest} onClick={handleClick}>
      {children}
    </a>
  )
}
