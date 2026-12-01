# Build + chạy API trên Render (Docker). Render: Root Directory = BE, Dockerfile Path = ./Dockerfile
# Cấu hình (chuỗi kết nối, JWT, Cloudinary, PayOS, CORS) đặt bằng biến môi trường trên Render, xem docs/deploy-render-vercel.md

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

# Restore trước để tận dụng cache khi chỉ đổi code
COPY DayCareElderlyService.API/DayCareElderlyService.API.csproj DayCareElderlyService.API/
COPY DayCareElderlyService.BLL/DayCareElderlyService.BLL.csproj DayCareElderlyService.BLL/
COPY DayCareElderlyService.DAL/DayCareElderlyService.DAL.csproj DayCareElderlyService.DAL/
COPY DayCareElderlyService.Models/DayCareElderlyService.Models.csproj DayCareElderlyService.Models/
RUN dotnet restore DayCareElderlyService.API/DayCareElderlyService.API.csproj

COPY DayCareElderlyService.API/ DayCareElderlyService.API/
COPY DayCareElderlyService.BLL/ DayCareElderlyService.BLL/
COPY DayCareElderlyService.DAL/ DayCareElderlyService.DAL/
COPY DayCareElderlyService.Models/ DayCareElderlyService.Models/
RUN dotnet publish DayCareElderlyService.API/DayCareElderlyService.API.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app .

# Production: không chạy seed dữ liệu demo (DbInitializer chỉ chạy ở Development)
ENV ASPNETCORE_ENVIRONMENT=Production
# Render truyền cổng qua biến PORT (mặc định 10000); chạy local thì dùng 8080
EXPOSE 8080
CMD ["sh", "-c", "dotnet DayCareElderlyService.API.dll --urls http://0.0.0.0:${PORT:-8080}"]
