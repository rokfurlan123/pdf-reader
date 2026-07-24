namespace PdfReader;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();

        var smokeMode = args.Any(argument =>
            string.Equals(argument, "--smoke", StringComparison.OrdinalIgnoreCase));
        var initialPdf = args.FirstOrDefault(argument =>
            !argument.StartsWith("--", StringComparison.Ordinal));

        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, eventArgs) =>
            CrashLog.WriteAndShow(eventArgs.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, eventArgs) =>
            CrashLog.Write(eventArgs.ExceptionObject as Exception ??
                           new Exception("Unknown application error."));

        Application.Run(new MainForm(initialPdf, smokeMode));
    }
}
