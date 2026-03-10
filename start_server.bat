@echo off
chcp 65001 >nul
echo ========================================
echo    BUSWAY - Servidor Local
echo ========================================
echo.
echo Verificando se Python está instalado...
echo.

python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Python não está instalado!
    echo.
    echo 📝 INSTRUÇÕES:
    echo.
    echo 1. Baixe Python em: https://www.python.org/downloads/
    echo    ^(IMPORTANTE: Marque "Add Python to PATH"^)
    echo.
    echo 2. Após instalar, REINICIE o computador
    echo.
    echo 3. Execute este arquivo novamente
    echo.
    echo OU use outra opção no arquivo LEIA-ME-IMPORTANTE.txt
    echo.
    pause
    start "" "LEIA-ME-IMPORTANTE.txt"
    exit /b
)

echo ✅ Python encontrado!
echo.
echo Iniciando servidor na porta 8000...
echo.
echo ========================================
echo 🌐 Acesse no navegador:
echo.
echo    http://localhost:8000
echo.
echo ========================================
echo.
echo 💡 DICA: Deixe esta janela aberta
echo    Para parar o servidor: Ctrl+C
echo.
echo ========================================
echo.

cd /d "%~dp0"

timeout /t 2 /nobreak >nul

start http://localhost:8000

python -m http.server 8000

pause
