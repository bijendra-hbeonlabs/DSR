$branch = "dev"

Write-Host "======================================="
Write-Host "   Auto Git Push Started..."
Write-Host "   Branch : $branch"
Write-Host "======================================="

while ($true)
{
    git add .

    git diff --cached --quiet

    if ($LASTEXITCODE -ne 0)
    {
        $time = Get-Date -Format "yyyy-MM-dd HH:mm:ss"

        git commit -m "Auto Update $time"

        git push origin $branch

        Write-Host "[$time] Changes pushed successfully."
    }

    Start-Sleep -Seconds 5
}