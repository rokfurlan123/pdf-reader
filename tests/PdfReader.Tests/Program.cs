using PdfReader;

var failures = new List<string>();

void Check(bool condition, string message)
{
    if (!condition)
    {
        failures.Add(message);
    }
}

var state = new ReaderState();
Check(state.ZoomPercent == 100, "Zoom starts at 100%.");
Check(
    state.Perspective == CanvasPerspective.Horizontal,
    "Canvas starts in the horizontal perspective.");
state.SetPerspective(CanvasPerspective.Vertical);
Check(
    state.Perspective == CanvasPerspective.Vertical,
    "Canvas can switch to the vertical perspective.");
state.SetPerspective(CanvasPerspective.Horizontal);
Check(
    state.Perspective == CanvasPerspective.Horizontal,
    "Canvas can switch back to the horizontal perspective.");
state.SetPerspective(CanvasPerspective.Music);
Check(
    state.Perspective == CanvasPerspective.Music,
    "Canvas can switch to the whitespace-compacted music perspective.");
state.SetPerspective(CanvasPerspective.Ultra);
Check(
    state.Perspective == CanvasPerspective.Ultra,
    "Canvas can switch to the ultra-compact music ribbon.");
state.SetPerspective(CanvasPerspective.Horizontal);
state.ZoomIn();
Check(state.ZoomPercent == 120, "Zoom in advances one step.");
state.ZoomOut();
Check(state.ZoomPercent == 100, "Zoom out reverses one step.");
state.SetZoom(999);
Check(state.Zoom == ReaderState.MaximumZoom, "Zoom has an upper bound.");
state.SetZoom(-999);
Check(state.Zoom == ReaderState.MinimumZoom, "Zoom has a lower bound.");
state.ResetZoom();
Check(state.ZoomPercent == 100, "Reset returns to 100%.");

var tempRoot = Path.Combine(
    Path.GetTempPath(),
    $"pdf-reader-tests-{Environment.ProcessId}");
Directory.CreateDirectory(tempRoot);

try
{
    var validPdf = Path.Combine(tempRoot, "valid.pdf");
    File.WriteAllBytes(validPdf, "%PDF-1.4\n%%EOF\n"u8.ToArray());
    Check(
        PdfFile.TryValidate(validPdf, out var resolved, out var validError),
        $"A local PDF is accepted: {validError}");
    Check(
        resolved == Path.GetFullPath(validPdf),
        "A validated PDF returns its full path.");

    var invalidPdf = Path.Combine(tempRoot, "invalid.pdf");
    File.WriteAllText(invalidPdf, "not a PDF");
    Check(
        !PdfFile.TryValidate(invalidPdf, out _, out _),
        "A false .pdf file is rejected.");

    var textFile = Path.Combine(tempRoot, "document.txt");
    File.WriteAllBytes(textFile, "%PDF-1.4\n"u8.ToArray());
    Check(
        !PdfFile.TryValidate(textFile, out _, out _),
        "A non-.pdf extension is rejected.");

    Check(
        !PdfFile.TryValidate(
            Path.Combine(tempRoot, "missing.pdf"),
            out _,
            out _),
        "A missing PDF is rejected.");
    Check(
        !PdfFile.TryValidate(null, out _, out _),
        "An empty selection is rejected.");
}
finally
{
    Directory.Delete(tempRoot, recursive: true);
}

if (failures.Count > 0)
{
    Console.Error.WriteLine("PDF Reader tests failed:");
    foreach (var failure in failures)
    {
        Console.Error.WriteLine($"- {failure}");
    }
    return 1;
}

Console.WriteLine("All PDF Reader tests passed.");
return 0;
