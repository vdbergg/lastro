import { parseDocument, type DocumentVersion } from '../domain/corpus';

const files = import.meta.glob<string>('../../corpus/documents/*.md', { query: '?raw', import: 'default', eager: true });

export const corpusFiles = Object.entries(files).map(([path, content]) => ({ name: path.split('/').pop()!, content }));

export const corpus: DocumentVersion[] = corpusFiles.map((file) => parseDocument(file.name, file.content));
