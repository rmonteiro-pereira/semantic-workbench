param location string
param subnetId string
param storageId string
param vaultId string
param registryId string
param existingPrivateDnsZoneIds object = {}

var createZones = empty(existingPrivateDnsZoneIds)
var virtualNetworkId = substring(subnetId, 0, lastIndexOf(subnetId, '/subnets/'))

resource fileZone 'Microsoft.Network/privateDnsZones@2024-06-01' = if (createZones) {
  name: 'privatelink.file.${environment().suffixes.storage}'
  location: 'global'
}

resource fileLink 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2024-06-01' = if (createZones) {
  parent: fileZone
  name: 'workbench-${uniqueString(virtualNetworkId)}'
  location: 'global'
  properties: {
    registrationEnabled: false
    virtualNetwork: {
      id: virtualNetworkId
    }
  }
}

resource fileEndpoint 'Microsoft.Network/privateEndpoints@2024-05-01' = {
  name: '${last(split(storageId, '/'))}-pe'
  location: location
  properties: {
    subnet: {
      id: subnetId
    }
    privateLinkServiceConnections: [
      {
        name: 'file'
        properties: {
          privateLinkServiceId: storageId
          groupIds: ['file']
        }
      }
    ]
  }
}

resource fileZoneGroup 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = {
  parent: fileEndpoint
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [
      {
        name: 'file'
        properties: {
          privateDnsZoneId: createZones ? fileZone.id : existingPrivateDnsZoneIds.file
        }
      }
    ]
  }
}

resource vaultZone 'Microsoft.Network/privateDnsZones@2024-06-01' = if (createZones) {
  name: 'privatelink${replace(environment().suffixes.keyvaultDns, '.vault.', '.vaultcore.')}'
  location: 'global'
}

resource vaultLink 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2024-06-01' = if (createZones) {
  parent: vaultZone
  name: 'workbench-${uniqueString(virtualNetworkId)}'
  location: 'global'
  properties: {
    registrationEnabled: false
    virtualNetwork: {
      id: virtualNetworkId
    }
  }
}

resource vaultEndpoint 'Microsoft.Network/privateEndpoints@2024-05-01' = {
  name: '${last(split(vaultId, '/'))}-pe'
  location: location
  properties: {
    subnet: {
      id: subnetId
    }
    privateLinkServiceConnections: [
      {
        name: 'vault'
        properties: {
          privateLinkServiceId: vaultId
          groupIds: ['vault']
        }
      }
    ]
  }
}

resource vaultZoneGroup 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = {
  parent: vaultEndpoint
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [
      {
        name: 'vault'
        properties: {
          privateDnsZoneId: createZones ? vaultZone.id : existingPrivateDnsZoneIds.vault
        }
      }
    ]
  }
}

resource registryZone 'Microsoft.Network/privateDnsZones@2024-06-01' = if (createZones) {
  // acrLoginServer starts with a dot (.azurecr.io), like keyvaultDns.
  name: 'privatelink${environment().suffixes.acrLoginServer}'
  location: 'global'
}

resource registryLink 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2024-06-01' = if (createZones) {
  parent: registryZone
  name: 'workbench-${uniqueString(virtualNetworkId)}'
  location: 'global'
  properties: {
    registrationEnabled: false
    virtualNetwork: {
      id: virtualNetworkId
    }
  }
}

resource registryEndpoint 'Microsoft.Network/privateEndpoints@2024-05-01' = {
  name: '${last(split(registryId, '/'))}-pe'
  location: location
  properties: {
    subnet: {
      id: subnetId
    }
    privateLinkServiceConnections: [
      {
        name: 'registry'
        properties: {
          privateLinkServiceId: registryId
          groupIds: ['registry']
        }
      }
    ]
  }
}

resource registryZoneGroup 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = {
  parent: registryEndpoint
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [
      {
        name: 'registry'
        properties: {
          privateDnsZoneId: createZones ? registryZone.id : existingPrivateDnsZoneIds.registry
        }
      }
    ]
  }
}
