import { parseDocument, type DocumentVersion } from '../domain/corpus';

const files = import.meta.glob<string>('../../corpus/documents/*.md', { query: '?raw', import: 'default', eager: true });

export const corpus: DocumentVersion[] = Object.entries(files).map(([path, content]) => parseDocument(path.split('/').pop()!, content));
