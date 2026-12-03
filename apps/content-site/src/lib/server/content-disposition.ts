const toAsciiFallback = (value: string): string => value.replace(/[^\x20-\x7e]|["\\]/g, "-");

// encodeURIComponent leaves ' ( ) * unescaped; RFC 5987 attr-char excludes them. It also throws
// on a lone surrogate, which a name truncated in the middle of a surrogate pair contains.
const encodeRfc5987 = (value: string): string =>
  encodeURIComponent(value.toWellFormed()).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );

/**
 * Builds an attachment `content-disposition` value. `fallbackName` goes into the plain
 * `filename` parameter and is forced to printable ASCII, because Node's `Response` rejects
 * header values with non-Latin-1 characters. `fileName` may contain any Unicode and is sent
 * as the RFC 5987 `filename*` parameter.
 */
export const buildAttachmentContentDisposition = ({
  fallbackName,
  fileName
}: {
  fallbackName: string;
  fileName: string;
}): string =>
  `attachment; filename="${toAsciiFallback(fallbackName)}"; filename*=UTF-8''${encodeRfc5987(fileName)}`;
