targetScope = 'resourceGroup'

param location string = resourceGroup().location
param names object
param subnetId string
param internal bool = true
@description('Use private endpoints and disable public access to Storage, Key Vault and the registry.')
param enablePrivateEndpoints bool = true
@description('Existing dedicated private endpoint subnet, separate from the Container Apps infrastructure subnet.')
param privateEndpointSubnetId string = ''
@description('Optional central DNS zone IDs keyed by file, vault and registry. Supply all three to avoid creating zones and links.')
param existingPrivateDnsZoneIds object = {}
@description('Disable only for first-time provisioning before the approved image and vault secrets exist.')
param provisionApp bool = true
@minLength(1)
param image string
param entraTenantId string
param entraClientId string
param publicUrl string
@minLength(1)
param bootstrapAdmins array
@description('Verified e-mail addresses or stable identity IDs admitted at sign-in; empty disables the additional allow-list.')
param allowedPrincipals array
@description('Environment variable names mapped to existing Key Vault secret names; must include SW_SESSION_KEY and SW_OIDC_CLIENT_SECRET.')
param secretNames object

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  params: {
    location: location
    name: names.monitoring
  }
}
module environment 'modules/environment.bicep' = {
  name: 'environment'
  params: {
    location: location
    name: names.environment
    subnetId: subnetId
    internal: internal
    workspaceId: monitoring.outputs.id
    customerId: monitoring.outputs.customerId
  }
}
module storage 'modules/storage.bicep' = {
  name: 'storage'
  params: {
    enablePrivateEndpoints: enablePrivateEndpoints
    location: location
    name: names.storage
    shareName: names.share
    environmentName: environment.outputs.environmentName
    mountName: names.mount
  }
}
module vault 'modules/key-vault.bicep' = {
  name: 'key-vault'
  params: {
    enablePrivateEndpoints: enablePrivateEndpoints
    location: location
    name: names.vault
    tenantId: entraTenantId
  }
}
module registry 'modules/registry.bicep' = {
  name: 'registry'
  params: {
    enablePrivateEndpoints: enablePrivateEndpoints
    location: location
    name: names.registry
  }
}
module privateEndpoints 'modules/private-endpoints.bicep' = if (enablePrivateEndpoints) {
  name: 'private-endpoints'
  params: {
    location: location
    subnetId: privateEndpointSubnetId
    storageId: storage.outputs.id
    vaultId: vault.outputs.id
    registryId: registry.outputs.id
    existingPrivateDnsZoneIds: existingPrivateDnsZoneIds
  }
}
module identity 'modules/identity.bicep' = {
  name: 'identity'
  params: {
    location: location
    name: names.identity
    registryName: names.registry
    vaultName: names.vault
  }
  dependsOn: [
    registry
    vault
  ]
}
module app 'modules/container-app.bicep' = if (provisionApp) {
  name: 'container-app'
  params: {
    location: location
    name: names.app
    environmentId: environment.outputs.id
    internal: internal
    image: image
    identityId: identity.outputs.id
    registryServer: registry.outputs.server
    vaultUri: vault.outputs.uri
    mountName: storage.outputs.registeredMountName
    entraTenantId: entraTenantId
    entraClientId: entraClientId
    publicUrl: publicUrl
    bootstrapAdmins: bootstrapAdmins
    allowedPrincipals: allowedPrincipals
    secretNames: secretNames
  }
  dependsOn: [
    privateEndpoints
  ]
}

output appName string = names.app
