namespace PdfReader;

internal static class CrashLog
{
    private static readonly string LogPath = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "PDF Reader",
        "crash.log");

    public static void Write(Exception exception)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(LogPath)!);
            File.AppendAllText(
                LogPath,
                $"[{DateTimeOffset.Now:O}]\n{exception}\n\n");
        }
        catch
        {
            // Logging must never hide the original error.
        }
    }

    public static void WriteAndShow(Exception exception)
    {
        Write(exception);
        MessageBox.Show(
            $"PDF Reader encountered an error.\n\n{exception.Message}\n\n" +
            $"Details were saved to:\n{LogPath}",
            "PDF Reader",
            MessageBoxButtons.OK,
            MessageBoxIcon.Error);
    }
}
