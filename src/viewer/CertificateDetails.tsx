import { Fragment, type ReactNode, useState } from 'react'
import { Button, Link } from 'react-aria-components'
import { attributeLabel, formatDateTime, type MessageKey, t } from '../i18n.ts'
import {
  type Certificate,
  type CertificateExtension,
  type DistinguishedName,
  findExtension,
  type GeneralName,
  type GeneralNameType,
  type NamedOid,
} from '../lib/x509.ts'
import { validityOf } from './chain.ts'

// --- Layout primitives -------------------------------------------------------

const focusRing = 'outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent rounded-sm'

function Section({ title, critical, children }: { title: string; critical?: boolean; children: ReactNode }) {
  return (
    <section className="border-t border-line px-5 py-5 first:border-t-0 sm:px-8">
      <div className="grid grid-cols-1 gap-x-7 gap-y-1.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <h2 className="mb-1.5 text-[0.95rem] font-semibold sm:text-right">{title}</h2>
        <div className="mb-1.5 hidden items-center sm:flex">
          {critical && (
            <span className="rounded-full bg-raised px-2 py-0.5 text-xs font-medium text-muted">{t('critical')}</span>
          )}
        </div>
        <dl className="contents">{children}</dl>
      </div>
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="font-medium text-muted sm:text-right">{label}</dt>
      <dd className="mb-1 min-w-0 wrap-anywhere sm:mb-0">{children}</dd>
    </>
  )
}

/** Vertical gap between repeated groups (policies, SCTs, ...) inside a section. */
const GroupGap = () => <div className="col-span-full h-2" aria-hidden="true" />

/** Hex and other long machine values: one line by default, expandable. */
function LongValue({ value }: { value: string }) {
  const [expanded, setExpanded] = useState(false)
  // 20 bytes (serial numbers, key identifiers) is 59 characters and always fits on one line.
  if (value.length <= 64) return <span className="font-mono text-[0.8rem]">{value}</span>
  return (
    <div className="flex items-start gap-3">
      <span className={`min-w-0 flex-1 font-mono text-[0.8rem] ${expanded ? 'break-all' : 'truncate'}`}>{value}</span>
      <Button
        onPress={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className={`shrink-0 cursor-pointer text-xs text-accent data-hovered:underline ${focusRing}`}
      >
        {expanded ? t('showLess') : t('showAll')}
      </Button>
    </div>
  )
}

function MaybeLink({ value }: { value: string }) {
  if (!/^https?:\/\//i.test(value)) return <>{value}</>
  return (
    <Link
      href={value}
      target="_blank"
      rel="noreferrer"
      className={`cursor-pointer text-accent underline underline-offset-2 ${focusRing}`}
    >
      {value}
    </Link>
  )
}

const oidLabel = ({ name, oid }: NamedOid) => (name ? `${name} (${oid})` : oid)

// --- Sections ----------------------------------------------------------------

function NameFields({ name, onSelectCommonName }: { name: DistinguishedName; onSelectCommonName?: () => void }) {
  return (
    <>
      {name.attributes.map((attribute) => (
        <Field key={`${attribute.oid}=${attribute.value}`} label={attributeLabel(attribute.key, attribute.oid)}>
          {attribute.key === 'commonName' && onSelectCommonName ? (
            <Button
              onPress={onSelectCommonName}
              className={`cursor-pointer text-left text-accent underline underline-offset-2 ${focusRing}`}
            >
              {attribute.value}
            </Button>
          ) : (
            attribute.value
          )}
        </Field>
      ))}
    </>
  )
}

const generalNameLabels: Record<GeneralNameType, MessageKey> = {
  dns: 'gnDns',
  email: 'gnEmail',
  uri: 'gnUri',
  ip: 'gnIp',
  directory: 'gnDirectory',
  registeredId: 'gnRegisteredId',
  other: 'gnOther',
}

function GeneralNameFields({ names, label }: { names: GeneralName[]; label?: string }) {
  return (
    <>
      {names.map((name) => (
        <Field key={`${name.type}:${name.value}`} label={label ?? t(generalNameLabels[name.type])}>
          {name.type === 'uri' ? <MaybeLink value={name.value} /> : name.value}
        </Field>
      ))}
    </>
  )
}

function ValiditySection({ certificate }: { certificate: Certificate }) {
  const { state, days } = validityOf(certificate)
  const badge =
    state === 'valid'
      ? { text: `${t('statusValid')} · ${t('daysLeft', days)}`, className: days <= 14 ? 'text-warn' : 'text-ok' }
      : state === 'expired'
        ? { text: `${t('statusExpired')} · ${t('daysAgo', days)}`, className: 'text-danger' }
        : { text: `${t('statusNotYetValid')} · ${t('startsIn', days)}`, className: 'text-danger' }
  const date = (value: Date) => (
    <>
      {formatDateTime(value)}
      <span className="ml-3 text-xs whitespace-nowrap text-muted">{value.toUTCString()}</span>
    </>
  )
  return (
    <Section title={t('validity')}>
      <Field label={t('notBefore')}>{date(certificate.notBefore)}</Field>
      <Field label={t('notAfter')}>
        {date(certificate.notAfter)}
        <div className={`mt-0.5 text-xs font-medium ${badge.className}`}>{badge.text}</div>
      </Field>
    </Section>
  )
}

function PublicKeySection({ certificate }: { certificate: Certificate }) {
  const key = certificate.publicKey
  return (
    <Section title={t('publicKeyInfo')}>
      <Field label={t('algorithm')}>{key.algorithm}</Field>
      {key.keySize !== undefined && <Field label={t('keySize')}>{t('bits', key.keySize)}</Field>}
      {key.type === 'rsa' && (
        <>
          <Field label={t('exponent')}>{key.exponent}</Field>
          <Field label={t('modulus')}>
            <LongValue value={key.modulus} />
          </Field>
        </>
      )}
      {key.type === 'ec' && <Field label={t('curve')}>{key.curve.name ?? key.curve.oid}</Field>}
      {key.type !== 'rsa' && (
        <Field label={t('publicValue')}>
          <LongValue value={key.publicValue} />
        </Field>
      )}
    </Section>
  )
}

/** One section per extension, in the order Firefox's viewer presents them. */
const extensionOrder: CertificateExtension['kind'][] = [
  'basicConstraints',
  'keyUsage',
  'extKeyUsage',
  'nameConstraints',
  'tlsFeature',
  'subjectKeyId',
  'authorityKeyId',
  'crlDistributionPoints',
  'authorityInfoAccess',
  'certificatePolicies',
  'sctList',
]

function ExtensionSection({ extension }: { extension: CertificateExtension }) {
  const critical = extension.critical
  switch (extension.kind) {
    case 'basicConstraints':
      return (
        <Section title={t('basicConstraints')} critical={critical}>
          <Field label={t('certificateAuthority')}>{extension.ca ? t('yes') : t('no')}</Field>
          {extension.pathLength !== undefined && <Field label={t('pathLength')}>{extension.pathLength}</Field>}
        </Section>
      )
    case 'keyUsage':
      return (
        <Section title={t('keyUsages')} critical={critical}>
          <Field label={t('purposes')}>{extension.usages.join(', ') || t('none')}</Field>
        </Section>
      )
    case 'extKeyUsage':
      return (
        <Section title={t('extKeyUsages')} critical={critical}>
          <Field label={t('purposes')}>{extension.purposes.map((p) => p.name ?? p.oid).join(', ')}</Field>
        </Section>
      )
    case 'nameConstraints':
      return (
        <Section title={t('nameConstraints')} critical={critical}>
          <GeneralNameFields names={extension.permitted} label={t('permitted')} />
          <GeneralNameFields names={extension.excluded} label={t('excluded')} />
        </Section>
      )
    case 'tlsFeature':
      return (
        <Section title={t('tlsFeature')} critical={critical}>
          <Field label={t('feature')}>{extension.features.join(', ')}</Field>
        </Section>
      )
    case 'subjectKeyId':
      return (
        <Section title={t('subjectKeyId')} critical={critical}>
          <Field label={t('keyId')}>
            <LongValue value={extension.keyId} />
          </Field>
        </Section>
      )
    case 'authorityKeyId':
      return (
        <Section title={t('authorityKeyId')} critical={critical}>
          {extension.keyId && (
            <Field label={t('keyId')}>
              <LongValue value={extension.keyId} />
            </Field>
          )}
          <GeneralNameFields names={extension.issuer} label={t('issuer')} />
          {extension.serialNumber && (
            <Field label={t('serialNumber')}>
              <LongValue value={extension.serialNumber} />
            </Field>
          )}
        </Section>
      )
    case 'crlDistributionPoints':
      return (
        <Section title={t('crlEndpoints')} critical={critical}>
          {extension.points.map((point) => (
            <Field key={point.value} label={t('distributionPoint')}>
              <MaybeLink value={point.value} />
            </Field>
          ))}
        </Section>
      )
    case 'authorityInfoAccess':
      return (
        <Section title={t('authorityInfo')} critical={critical}>
          {extension.entries.map((entry, index) => (
            <Fragment key={`${entry.method.oid} ${entry.location.value}`}>
              {index > 0 && <GroupGap />}
              <Field label={t('location')}>
                <MaybeLink value={entry.location.value} />
              </Field>
              <Field label={t('method')}>{entry.method.name ?? entry.method.oid}</Field>
            </Fragment>
          ))}
        </Section>
      )
    case 'certificatePolicies':
      return (
        <Section title={t('certificatePolicies')} critical={critical}>
          {extension.policies.map((policy, index) => (
            <Fragment key={policy.oid}>
              {index > 0 && <GroupGap />}
              <Field label={t('policy')}>{oidLabel(policy)}</Field>
              {policy.cps.map((uri) => (
                <Field key={uri} label={t('cps')}>
                  <MaybeLink value={uri} />
                </Field>
              ))}
              {policy.notices.map((notice) => (
                <Field key={notice} label={t('userNotice')}>
                  {notice}
                </Field>
              ))}
            </Fragment>
          ))}
        </Section>
      )
    case 'sctList':
      return (
        <Section title={t('embeddedScts')} critical={critical}>
          {extension.scts.map((sct, index) => (
            <Fragment key={`${sct.logId}@${sct.timestamp.getTime()}`}>
              {index > 0 && <GroupGap />}
              <Field label={t('logId')}>
                <LongValue value={sct.logId} />
              </Field>
              <Field label={t('signatureAlgorithm')}>{sct.signatureAlgorithm}</Field>
              <Field label={t('version')}>{sct.version}</Field>
              <Field label={t('timestamp')}>
                {formatDateTime(sct.timestamp)}
                <span className="ml-3 text-xs whitespace-nowrap text-muted">{sct.timestamp.toUTCString()}</span>
              </Field>
            </Fragment>
          ))}
        </Section>
      )
    default:
      return null
  }
}

function OtherExtensionsSection({ certificate }: { certificate: Certificate }) {
  const others = certificate.extensions.filter((e) => e.kind === 'unknown')
  if (others.length === 0) return null
  return (
    <Section title={t('otherExtensions')}>
      {others.map((extension) => (
        <Field key={extension.oid} label={extension.name ?? extension.oid}>
          {extension.name && <div className="text-xs text-muted">{extension.oid}</div>}
          {extension.critical && <div className="text-xs font-medium text-muted">{t('critical')}</div>}
          <LongValue value={extension.value} />
        </Field>
      ))}
    </Section>
  )
}

interface CertificateDetailsProps {
  certificate: Certificate
  /** Jumps to the issuing certificate, when it is part of the chain. */
  onSelectIssuer?: () => void
}

export function CertificateDetails({ certificate, onSelectIssuer }: CertificateDetailsProps) {
  const subjectAltName = findExtension(certificate, 'subjectAltName')
  const issuerAltName = findExtension(certificate, 'issuerAltName')
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <Section title={t('subjectName')}>
        <NameFields name={certificate.subject} />
      </Section>
      <Section title={t('issuerName')}>
        <NameFields name={certificate.issuer} onSelectCommonName={onSelectIssuer} />
      </Section>
      <ValiditySection certificate={certificate} />
      {subjectAltName && (
        <Section title={t('subjectAltNames')} critical={subjectAltName.critical}>
          <GeneralNameFields names={subjectAltName.names} />
        </Section>
      )}
      {issuerAltName && (
        <Section title={t('issuerAltNames')} critical={issuerAltName.critical}>
          <GeneralNameFields names={issuerAltName.names} />
        </Section>
      )}
      <PublicKeySection certificate={certificate} />
      <Section title={t('miscellaneous')}>
        <Field label={t('serialNumber')}>
          <LongValue value={certificate.serialNumber} />
        </Field>
        <Field label={t('signatureAlgorithm')}>
          {certificate.signatureAlgorithm.name ?? certificate.signatureAlgorithm.oid}
        </Field>
        <Field label={t('version')}>{certificate.version}</Field>
      </Section>
      {extensionOrder.map((kind) =>
        certificate.extensions
          .filter((extension) => extension.kind === kind)
          .map((extension) => <ExtensionSection key={extension.oid} extension={extension} />),
      )}
      <OtherExtensionsSection certificate={certificate} />
    </div>
  )
}
