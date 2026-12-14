/**
 * UI strings. Technical identifiers that certificate tooling shows in English
 * everywhere (algorithm names, key usages, policy names) are intentionally not
 * translated; see src/lib/oids.ts.
 */

const en = {
  appTitle: 'Certificate',
  hierarchy: 'Certificate Hierarchy',
  capturedAt: 'Retrieved',

  roleRoot: 'Root certificate',
  roleIntermediate: 'Intermediate certificate',
  roleLeaf: 'Server certificate',
  missingIssuer: 'Not included in the chain',

  statusValid: 'Valid',
  statusExpired: 'Expired',
  statusNotYetValid: 'Not yet valid',
  daysLeft: '$1 days left',
  daysAgo: '$1 days ago',
  startsIn: 'starts in $1 days',

  subjectName: 'Subject Name',
  issuerName: 'Issuer Name',
  validity: 'Validity',
  notBefore: 'Not Before',
  notAfter: 'Not After',
  subjectAltNames: 'Subject Alt Names',
  issuerAltNames: 'Issuer Alt Names',
  publicKeyInfo: 'Public Key Info',
  algorithm: 'Algorithm',
  keySize: 'Key Size',
  bits: '$1 bits',
  exponent: 'Exponent',
  modulus: 'Modulus',
  curve: 'Curve',
  publicValue: 'Public Value',
  miscellaneous: 'Miscellaneous',
  serialNumber: 'Serial Number',
  signatureAlgorithm: 'Signature Algorithm',
  version: 'Version',
  basicConstraints: 'Basic Constraints',
  certificateAuthority: 'Certificate Authority',
  yes: 'Yes',
  no: 'No',
  pathLength: 'Path Length Limit',
  keyUsages: 'Key Usages',
  extKeyUsages: 'Extended Key Usages',
  purposes: 'Purposes',
  subjectKeyId: 'Subject Key ID',
  authorityKeyId: 'Authority Key ID',
  keyId: 'Key ID',
  issuer: 'Issuer',
  crlEndpoints: 'CRL Endpoints',
  distributionPoint: 'Distribution Point',
  authorityInfo: 'Authority Info (AIA)',
  location: 'Location',
  method: 'Method',
  certificatePolicies: 'Certificate Policies',
  policy: 'Policy',
  cps: 'CPS',
  userNotice: 'User Notice',
  embeddedScts: 'Embedded SCTs',
  logId: 'Log ID',
  timestamp: 'Timestamp',
  nameConstraints: 'Name Constraints',
  permitted: 'Permitted',
  excluded: 'Excluded',
  tlsFeature: 'TLS Feature',
  feature: 'Feature',
  otherExtensions: 'Other Extensions',
  critical: 'Critical',
  none: 'None',
  showAll: 'Show all',
  showLess: 'Show less',

  gnDns: 'DNS Name',
  gnEmail: 'Email Address',
  gnUri: 'URI',
  gnIp: 'IP Address',
  gnDirectory: 'Directory Name',
  gnRegisteredId: 'Registered ID',
  gnOther: 'Other Name',

  attrCommonName: 'Common Name',
  attrCountry: 'Country',
  attrOrganization: 'Organization',
  attrOrganizationalUnit: 'Organizational Unit',
  attrState: 'State/Province',
  attrLocality: 'Locality',
  attrSerialNumber: 'Serial Number',
  attrStreet: 'Street Address',
  attrPostalCode: 'Postal Code',
  attrBusinessCategory: 'Business Category',
  attrEmailAddress: 'Email Address',
  attrDomainComponent: 'Domain Component',
  attrUserId: 'User ID',
  attrTitle: 'Title',
  attrGivenName: 'Given Name',
  attrSurname: 'Surname',
  attrOrganizationIdentifier: 'Organization Identifier',
  attrJurisdictionCountry: 'Inc. Country',
  attrJurisdictionState: 'Inc. State/Province',
  attrJurisdictionLocality: 'Inc. Locality',

  loading: 'Loading…',
  emptyTitle: 'No certificate to show',
  emptyBody: 'Open the page you want to inspect and click the extension icon in the toolbar.',
  notHttpsTitle: 'This page is not served over HTTPS',
  notHttpsBody: 'Certificates are only available for https:// pages.',
  attachFailedTitle: 'Could not inspect this page',
  attachFailedBody:
    'Chrome does not allow extensions to inspect chrome:// pages, the Chrome Web Store, or tabs that another extension is debugging.',
  noCertificateTitle: 'Could not read the certificate',
  noCertificateBody: 'Reloading the page usually fixes this. Pages blocked by a certificate error cannot be inspected.',
  retryWithReload: 'Reload the page and retry',
  retrying: 'Retrieving…',
  parseErrorTitle: 'Could not parse the certificate',
}

type Messages = typeof en
export type MessageKey = keyof Messages

const ja: Messages = {
  appTitle: '証明書',
  hierarchy: '証明書の階層',
  capturedAt: '取得日時',

  roleRoot: 'ルート証明書',
  roleIntermediate: '中間証明書',
  roleLeaf: 'サーバー証明書',
  missingIssuer: 'チェーンに含まれていません',

  statusValid: '有効',
  statusExpired: '期限切れ',
  statusNotYetValid: '有効期間前',
  daysLeft: '残り $1 日',
  daysAgo: '$1 日前',
  startsIn: '$1 日後に開始',

  subjectName: '主体者名',
  issuerName: '発行者名',
  validity: '有効期間',
  notBefore: '開始日時',
  notAfter: '終了日時',
  subjectAltNames: '主体者代替名',
  issuerAltNames: '発行者代替名',
  publicKeyInfo: '公開鍵情報',
  algorithm: 'アルゴリズム',
  keySize: '鍵サイズ',
  bits: '$1 ビット',
  exponent: '指数',
  modulus: '母数',
  curve: '曲線',
  publicValue: '公開値',
  miscellaneous: 'その他の情報',
  serialNumber: 'シリアル番号',
  signatureAlgorithm: '署名アルゴリズム',
  version: 'バージョン',
  basicConstraints: '基本制約',
  certificateAuthority: '認証局',
  yes: 'はい',
  no: 'いいえ',
  pathLength: 'パス長の制限',
  keyUsages: '鍵用途',
  extKeyUsages: '拡張鍵用途',
  purposes: '目的',
  subjectKeyId: '主体者鍵識別子',
  authorityKeyId: '認証局鍵識別子',
  keyId: '鍵 ID',
  issuer: '発行者',
  crlEndpoints: 'CRL エンドポイント',
  distributionPoint: '配布ポイント',
  authorityInfo: '認証局情報 (AIA)',
  location: '場所',
  method: '方式',
  certificatePolicies: '証明書ポリシー',
  policy: 'ポリシー',
  cps: 'CPS',
  userNotice: 'ユーザー通知',
  embeddedScts: '埋め込まれた SCT',
  logId: 'ログ ID',
  timestamp: 'タイムスタンプ',
  nameConstraints: '名前制約',
  permitted: '許可',
  excluded: '除外',
  tlsFeature: 'TLS 機能',
  feature: '機能',
  otherExtensions: 'その他の拡張',
  critical: 'クリティカル',
  none: 'なし',
  showAll: 'すべて表示',
  showLess: '折りたたむ',

  gnDns: 'DNS 名',
  gnEmail: 'メールアドレス',
  gnUri: 'URI',
  gnIp: 'IP アドレス',
  gnDirectory: 'ディレクトリ名',
  gnRegisteredId: '登録 ID',
  gnOther: 'その他の名前',

  attrCommonName: '共通名',
  attrCountry: '国',
  attrOrganization: '組織',
  attrOrganizationalUnit: '組織単位',
  attrState: '都道府県',
  attrLocality: '市区町村',
  attrSerialNumber: 'シリアル番号',
  attrStreet: '番地',
  attrPostalCode: '郵便番号',
  attrBusinessCategory: '事業種別',
  attrEmailAddress: 'メールアドレス',
  attrDomainComponent: 'ドメイン構成要素',
  attrUserId: 'ユーザー ID',
  attrTitle: '役職',
  attrGivenName: '名',
  attrSurname: '姓',
  attrOrganizationIdentifier: '組織識別子',
  attrJurisdictionCountry: '設立管轄国',
  attrJurisdictionState: '設立管轄都道府県',
  attrJurisdictionLocality: '設立管轄市区町村',

  loading: '読み込み中…',
  emptyTitle: '表示する証明書がありません',
  emptyBody: '証明書を確認したいページを開き、ツールバーの拡張機能アイコンをクリックしてください。',
  notHttpsTitle: 'このページは HTTPS で接続されていません',
  notHttpsBody: '証明書を表示できるのは https:// のページだけです。',
  attachFailedTitle: 'このページは調べられませんでした',
  attachFailedBody:
    'chrome:// のページや Chrome ウェブストア、ほかの拡張機能がデバッグ中のタブは、Chrome の制限により拡張機能から調べられません。',
  noCertificateTitle: '証明書を取得できませんでした',
  noCertificateBody:
    'ページを再読み込みすると取得できることがあります。証明書エラーでブロックされているページは取得できません。',
  retryWithReload: 'ページを再読み込みして取得',
  retrying: '取得中…',
  parseErrorTitle: '証明書を解析できませんでした',
}

function detectLocale(): 'ja' | 'en' {
  // `?lang=` is a development aid for previewing the other language.
  const override = new URLSearchParams(globalThis.location?.search ?? '').get('lang')
  const language = override ?? globalThis.chrome?.i18n?.getUILanguage?.() ?? globalThis.navigator?.language ?? 'en'
  return language.toLowerCase().startsWith('ja') ? 'ja' : 'en'
}

export const locale = detectLocale()
const messages = locale === 'ja' ? ja : en

/** Looks up a message; `$1` is replaced by `substitution`. */
export function t(key: MessageKey, substitution?: string | number): string {
  const message = messages[key]
  return substitution === undefined ? message : message.replace('$1', String(substitution))
}

/** Label for a distinguished name attribute; falls back to the OID. */
export function attributeLabel(key: string | undefined, oid: string): string {
  if (!key) return oid
  const messageKey = `attr${key[0].toUpperCase()}${key.slice(1)}`
  return messageKey in messages ? messages[messageKey as MessageKey] : oid
}

const dateTimeFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'long' })
export const formatDateTime = (date: Date): string => dateTimeFormat.format(date)
