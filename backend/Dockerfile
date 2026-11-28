# The new system's backend: built with the Maven wrapper, run on a Java 21 runtime.
#   docker compose -f infra/docker-compose.yml up -d fig-backend
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -B -q dependency:go-offline
COPY src src
RUN ./mvnw -B -q package -DskipTests \
    && cp "$(ls target/fig-lms-backend-*.jar | grep -v plain | head -n 1)" /app.jar

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 fig && mkdir -p /data/files && chown fig /data/files
COPY --from=build /app.jar /opt/fig/app.jar
USER fig
ENV FIG_FILES_ROOT=/data/files
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/opt/fig/app.jar"]
