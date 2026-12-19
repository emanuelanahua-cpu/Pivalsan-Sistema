Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
rc = sh.Run("cmd.exe /c """ & folder & "\iniciar.bat""", 0, True)
If rc <> 0 Then
  MsgBox "No se pudo iniciar Panaderia Pivalsan." & vbCrLf & _
         "Revisa la carpeta logs dentro de la instalacion.", _
         vbExclamation, "Panaderia Pivalsan"
End If
