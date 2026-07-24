namespace PdfReader;

public static class PdfFile
{
    private static readonly byte[] Signature = "%PDF-"u8.ToArray();

    public static bool TryValidate(
        string? candidate,
        out string fullPath,
        out string error)
    {
        fullPath = string.Empty;
        error = string.Empty;

        if (string.IsNullOrWhiteSpace(candidate))
        {
            error = "Choose a PDF file.";
            return false;
        }

        try
        {
            fullPath = Path.GetFullPath(candidate);
            if (!File.Exists(fullPath))
            {
                error = "The selected file does not exist.";
                return false;
            }

            if (!string.Equals(
                    Path.GetExtension(fullPath),
                    ".pdf",
                    StringComparison.OrdinalIgnoreCase))
            {
                error = "The selected file is not a PDF.";
                return false;
            }

            Span<byte> header = stackalloc byte[Signature.Length];
            using var stream = new FileStream(
                fullPath,
                FileMode.Open,
                FileAccess.Read,
                FileShare.ReadWrite);
            if (stream.Read(header) != Signature.Length ||
                !header.SequenceEqual(Signature))
            {
                error = "The selected file is not a valid PDF.";
                return false;
            }

            return true;
        }
        catch (Exception exception) when (
            exception is IOException or
            UnauthorizedAccessException or
            NotSupportedException or
            ArgumentException)
        {
            error = $"The PDF could not be opened: {exception.Message}";
            return false;
        }
    }
}
