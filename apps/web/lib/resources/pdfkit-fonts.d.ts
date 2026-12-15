/** pdfkit ships these font modules and exports them, but @types/pdfkit does not describe them. They are font data objects passed to registerStdFonts(). */
declare module 'pdfkit/standard-fonts/Helvetica' { const font: object; export default font; }
declare module 'pdfkit/standard-fonts/HelveticaBold' { const font: object; export default font; }
declare module 'pdfkit/standard-fonts/HelveticaOblique' { const font: object; export default font; }
