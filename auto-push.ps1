$branch = "dev"

while ($true) {
    git add .

    git diff --cached --quiet
    if ($LASTEXITCODE -ne 0) {
        $time = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        git commit -m "Auto Update $time"
        git push origin $branch
    }

    Start-Sleep -Seconds 5
}