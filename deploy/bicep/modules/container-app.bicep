param location string
param name string
param environmentId string
param internal bool
param image string
param identityId string
param registryServer string
param vaultUri string
param mountName string
param entraTenantId string
param entraClientId string
param publicUrl string
param bootstrapAdmins array
param allowedPrincipals array
param secretNames object

var settings = {
  SW_MODE: 'server'
  SW_HOST: '0.0.0.0'
  SW_PORT: '4310'
  SW_SERVE_STATIC: '1'
  DATA_DIR: '/data'
  SW_CACHE_DIR: '/tmp/sw-cache'
  SW_TRUSTED_PROXY_HOPS: '1'
  SW_PUBLIC_URL: publicUrl
  SW_OIDC_PROVIDER: 'entra'
  SW_ENTRA_TENANT_ID: entraTenantId
  SW_OIDC_CLIENT_ID: entraClientId
  SW_API_AUDIENCE: entraClientId
  SW_OIDC_ISSUER: 'https://login.microsoftonline.com/${entraTenantId}/v2.0'
  SW_BOOTSTRAP_ADMINS: join(bootstrapAdmins, ',')
  SW_ALLOWED_PRINCIPALS: join(allowedPrincipals, ',')
}

resource app 'Microsoft.App/containerApps@2026-07-01' = {
  name: name
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identityId}': {} }
  }
  properties: {
    managedEnvironmentId: environmentId
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: !internal
        allowInsecure: false
        targetPort: 4310
        transport: 'auto'
      }
      registries: [
        {
          server: registryServer
          identity: identityId
        }
      ]
      secrets: [for entry in items(secretNames): {
          name: entry.value
          keyVaultUrl: '${vaultUri}secrets/${entry.value}'
          identity: identityId
        }]
    }
    template: {
      scale: {
        minReplicas: 1
        maxReplicas: 1
      }
      containers: [
        {
          name: 'workbench'
          image: image
          resources: {
            cpu: 1
            memory: '2Gi'
          }
          env: concat([for entry in items(settings): {
              name: entry.key
              value: entry.value
            }], [for entry in items(secretNames): {
              name: entry.key
              secretRef: entry.value
            }])
          volumeMounts: [
            {
              volumeName: 'workspace'
              mountPath: '/data'
            }
          ]
          probes: [for probe in [
              {
                type: 'Startup'
                path: '/healthz'
                failures: 60
              }
              {
                type: 'Liveness'
                path: '/healthz'
                failures: 3
              }
              {
                type: 'Readiness'
                path: '/readyz'
                failures: 3
              }
            ]: {
              type: probe.type
              httpGet: {
                path: probe.path
                port: 4310
                scheme: 'HTTP'
              }
              periodSeconds: 10
              failureThreshold: probe.failures
            }]
        }
      ]
      volumes: [
        {
          name: 'workspace'
          storageType: 'AzureFile'
          storageName: mountName
          mountOptions: 'uid=1000,gid=1000'
        }
      ]
    }
  }
}
