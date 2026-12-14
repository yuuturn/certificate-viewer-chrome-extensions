import type { ReactNode } from 'react'
import { Button, Tree, TreeItem, TreeItemContent, type TreeItemRenderProps } from 'react-aria-components'
import { t } from '../i18n.ts'
import { displayName } from '../lib/x509.ts'
import { type ChainEntry, type ChainRole, validityOf } from './chain.ts'

const MISSING_ISSUER = 'missing-issuer'

const roleLabel: Record<ChainRole, () => string> = {
  root: () => t('roleRoot'),
  intermediate: () => t('roleIntermediate'),
  leaf: () => t('roleLeaf'),
}

function Chevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`size-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`}
    >
      <path
        d="M6 3.5 10.5 8 6 12.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Row({ title, subtitle, tone }: { title: string; subtitle: string; tone?: 'danger' | 'warn' }) {
  return (
    <TreeItemContent>
      {({ hasChildItems, isExpanded, level, isSelected }) => (
        <div className="flex items-start gap-1 py-1.5 pr-3" style={{ paddingInlineStart: 8 + (level - 1) * 18 }}>
          {hasChildItems ? (
            <Button
              slot="chevron"
              className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded outline-none data-focus-visible:ring-2 ${
                isSelected
                  ? 'text-surface hover:bg-surface/20 data-focus-visible:ring-surface'
                  : 'text-muted hover:bg-raised data-focus-visible:ring-accent'
              }`}
            >
              <Chevron expanded={isExpanded} />
            </Button>
          ) : (
            <span className="size-5 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="truncate font-medium">{title}</div>
            <div
              className={`truncate text-xs ${
                // On the filled selection the row text is inverted; tone colours would not be readable there.
                isSelected
                  ? 'text-surface/80'
                  : tone === 'danger'
                    ? 'text-danger'
                    : tone === 'warn'
                      ? 'text-warn'
                      : 'text-muted'
              }`}
            >
              {subtitle}
            </div>
          </div>
        </div>
      )}
    </TreeItemContent>
  )
}

/** The selected certificate is a filled row, like the selection of a native list or tree. */
const itemClass = ({ isSelected, isHovered, isFocusVisible, isDisabled }: TreeItemRenderProps) =>
  [
    'cursor-default rounded-md outline-none',
    isSelected ? 'bg-accent text-surface' : isHovered ? 'bg-raised' : '',
    isFocusVisible ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : '',
    isDisabled ? 'opacity-70' : '',
  ].join(' ')

interface ChainTreeProps {
  /** Leaf first, root last (the order Chrome reports). */
  chain: ChainEntry[]
  selectedId: string
  onSelect: (id: string) => void
}

/**
 * The chain as a hierarchy: the root at the top, each certificate nested
 * under the one that issued it, and the server certificate at the bottom.
 */
export function ChainTree({ chain, selectedId, onSelect }: ChainTreeProps) {
  const now = Date.now()

  // Build from the leaf outwards so every certificate wraps the one it issued.
  let nested: ReactNode = null
  for (const entry of chain) {
    const validity = validityOf(entry.certificate, now)
    const problem =
      validity.state === 'expired'
        ? t('statusExpired')
        : validity.state === 'notYetValid'
          ? t('statusNotYetValid')
          : undefined
    nested = (
      <TreeItem key={entry.id} id={entry.id} textValue={entry.name} className={itemClass}>
        <Row
          title={entry.name}
          subtitle={problem ? `${roleLabel[entry.role]()} · ${problem}` : roleLabel[entry.role]()}
          tone={problem ? 'danger' : undefined}
        />
        {nested}
      </TreeItem>
    )
  }

  // Chrome does not always include the trust anchor. Show whose signature the
  // top certificate carries so the hierarchy still starts at the root.
  const top = chain.at(-1)
  const missingIssuer = top && !top.certificate.selfIssued ? displayName(top.certificate.issuer) : undefined
  if (missingIssuer) {
    nested = (
      <TreeItem id={MISSING_ISSUER} textValue={missingIssuer} className={itemClass}>
        <Row title={missingIssuer} subtitle={t('missingIssuer')} tone="warn" />
        {nested}
      </TreeItem>
    )
  }

  return (
    <Tree
      aria-label={t('hierarchy')}
      selectionMode="single"
      selectionBehavior="replace"
      disallowEmptySelection
      selectedKeys={[selectedId]}
      onSelectionChange={(keys) => {
        if (keys === 'all') return
        const [key] = keys
        if (key !== undefined) onSelect(String(key))
      }}
      disabledKeys={[MISSING_ISSUER]}
      defaultExpandedKeys={[MISSING_ISSUER, ...chain.map((entry) => entry.id)]}
      className="flex flex-col gap-0.5 outline-none"
    >
      {nested}
    </Tree>
  )
}
