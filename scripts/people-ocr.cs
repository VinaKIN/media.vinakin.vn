// Runs once per request. Only document bytes on stdin and recognized lines on stdout.
using System;
using System.IO;
using System.Linq;
using System.Text;
using Windows.Foundation;
using Windows.Data.Pdf;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

internal static class PeopleOcr {
    const int Limit = 10485760;

    static T Wait<T>(IAsyncOperation<T> op) {
        while(op.Status == AsyncStatus.Started) System.Threading.Thread.Sleep(10);
        return op.GetResults();
    }
    static void Wait(IAsyncAction op) {
        while(op.Status == AsyncStatus.Started) System.Threading.Thread.Sleep(10);
        op.GetResults();
    }

    static void Recognize(OcrEngine engine, IRandomAccessStream stream) {
        stream.Seek(0);
        var decoder = Wait(BitmapDecoder.CreateAsync(stream));
        if (decoder.PixelWidth > OcrEngine.MaxImageDimension ||
            decoder.PixelHeight > OcrEngine.MaxImageDimension ||
            ((long)decoder.PixelWidth * decoder.PixelHeight > 12000000)) throw new InvalidDataException();
        using(var bitmap = Wait(decoder.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8, BitmapAlphaMode.Premultiplied))) {
            var result = Wait(engine.RecognizeAsync(bitmap));
            foreach (var line in result.Lines) Console.WriteLine(line.Text);
        }
    }

    static int Main() {
        try {
            var languages = OcrEngine.AvailableRecognizerLanguages;
            var lang = languages.FirstOrDefault(x => x.LanguageTag.StartsWith("vi",StringComparison.OrdinalIgnoreCase))
                ?? languages.FirstOrDefault(x => x.LanguageTag.StartsWith("en",StringComparison.OrdinalIgnoreCase));
            var engine = lang == null ? null : OcrEngine.TryCreateFromLanguage(lang);
            if (engine == null) return 2;
            Console.OutputEncoding = new UTF8Encoding(false);
            using(var input = Console.OpenStandardInput())
            using(var buffer = new MemoryStream())
            using(var stream = new InMemoryRandomAccessStream()) {
                var chunk = new byte[8192];
                int n;
                while((n=input.Read(chunk,0,chunk.Length))>0) {
                    if (buffer.Length+n>Limit) return 3;
                    buffer.Write(chunk,0,n);
                }
                var data = buffer.ToArray();
                using (var writer = new DataWriter(stream)) {
                    writer.WriteBytes(data);
                    Wait(writer.StoreAsync());
                    writer.DetachStream();
                }
                stream.Seek(0);
                if(data.Length>5 && Encoding.ASCII.GetString(data,0,5)=="%PDF-") {
                    var pdf = Wait(PdfDocument.LoadFromStreamAsync(stream));
                    if(pdf.PageCount > 3 || pdf.PageCount==0) return 4;
                    Console.WriteLine(lang.LanguageTag + " " + pdf.PageCount);
                    for(uint i=0; i<pdf.PageCount; i++) {
                        using(var page=pdf.GetPage(i))
                        using(var output=new InMemoryRandomAccessStream()) {
                            var size=page.Size;
                            double scale=2000.0 / Math.Max(size.Width,size.Height);
                            var options=new PdfPageRenderOptions {
                                DestinationWidth=(uint)Math.Max(1,size.Width*scale),
                                DestinationHeight=(uint)Math.Max(1,size.Height*scale)
                            };
                            Wait(page.RenderToStreamAsync(output,options));
                            Recognize(engine, output);
                        }
                    }
                } else {
                    Console.WriteLine(lang.LanguageTag + " 1");
                    Recognize(engine,stream);
                }
            }
            return 0;
        } catch { return 3; }
    }
}
