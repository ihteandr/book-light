import { useEffect, useRef } from 'react';
import type { BookStructure } from '../types/book';
import { rewriteSfntFont } from '../utils/sfntFont';

interface BookFontFaceStylesProps {
  book: BookStructure;
}

export function BookFontFaceStyles({ book }: BookFontFaceStylesProps) {
  const fonts = book.fonts ?? [];
  const fontSourceKey = fonts.map((font) => `${font.id}:${font.name}`).join('|');
  const fontsRef = useRef(fonts);
  fontsRef.current = fonts;

  useEffect(() => {
    let isCancelled = false;
    const loadedFaces: FontFace[] = [];
    const fontsToLoad = fontsRef.current;

    const loadFontFace = async (family: string, source: BufferSource) => {
      const face = new FontFace(family, source);
      document.fonts.add(face);

      try {
        await face.load();
        loadedFaces.push(face);
        return face;
      } catch (error) {
        document.fonts.delete(face);
        throw error;
      }
    };

    const loadFonts = async () => {
      for (const font of fontsToLoad) {
        try {
          const source = await font.file.arrayBuffer();

          if (isCancelled) {
            return;
          }

          try {
            await loadFontFace(font.name, source.slice(0));
          } catch {
            const rewritten = rewriteSfntFont(source);

            if (!rewritten) {
              throw new Error('Unable to rewrite font tables');
            }

            await loadFontFace(font.name, rewritten);
          }
        } catch (error) {
          console.error(`Failed to load book font "${font.name}" for preview`, error);
        }
      }
    };

    void loadFonts();

    return () => {
      isCancelled = true;
      loadedFaces.forEach((face) => {
        document.fonts.delete(face);
      });
    };
  }, [fontSourceKey]);

  return null;
}
