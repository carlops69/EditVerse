!macro customInstall
  !insertmacro MUI_HEADER_TEXT "Bienvenido al instalador de EditVerse" "Instalará EditVerse en su computadora"
!macroend

!macro customUninstall
  !insertmacro MUI_HEADER_TEXT "Desinstalar EditVerse" "Eliminará EditVerse de su computadora"
!macroend

Function .onInstSuccess
  ; Crear entrada en el registro para desinstalación
  WriteRegStr HKCU "Software\EditVerse" "InstallPath" "$INSTDIR"
  WriteRegStr HKCU "Software\EditVerse" "Version" "${VERSION}"
  
  ; Preguntar si ejecutar la app
  MessageBox MB_YESNO "¡EditVerse se ha instalado correctamente! ¿Desea ejecutarlo ahora?" IDYES NoRun
  Exec '"$INSTDIR\EditVerse.exe"'
NoRun:
FunctionEnd

Function un.onUninstallSuccess
  ; Limpiar registro
  DeleteRegKey HKCU "Software\EditVerse"
FunctionEnd